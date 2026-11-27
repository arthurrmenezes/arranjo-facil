using System.Collections.Concurrent;
using ArranjoFacil.API.Data;
using ArranjoFacil.API.Models;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace ArranjoFacil.API.Services;

public enum PasswordCheck { Ok, Wrong, LockedOut }

/// <summary>
/// Conferência de senha com bloqueio por tentativas. Substitui o SignInManager.CheckPasswordSignInAsync porque ele:
///  - conta as falhas lendo e gravando (várias tentativas SIMULTÂNEAS contam como uma só, e o bloqueio nunca chega);
///  - só bloqueia contas que existem, então a mensagem "bloqueada" denuncia quais e-mails têm cadastro;
///  - não gasta tempo quando a conta não existe, e o tempo de resposta denuncia o cadastro do mesmo jeito.
/// Aqui a contagem é feita no banco (UPDATE ... + 1, atômico), e e-mails inexistentes também acumulam falhas e bloqueiam,
/// com a mesma mensagem e o mesmo tempo de uma conta de verdade.
/// </summary>
public class LoginGuard
{
    public const string LockedMessage = "Muitas tentativas de login. Aguarde alguns minutos e tente novamente.";

    private readonly UserManager<ApplicationUser> _users;
    private readonly ApplicationDbContext _context;
    private readonly GhostLockouts _ghosts;
    private readonly LockoutOptions _lockout;

    public LoginGuard(UserManager<ApplicationUser> users, ApplicationDbContext context, GhostLockouts ghosts, IOptions<IdentityOptions> identity)
    {
        _users = users;
        _context = context;
        _ghosts = ghosts;
        _lockout = identity.Value.Lockout;
    }

    /// <param name="user">A conta, ou null se o e-mail não tem cadastro (a contagem segue por e-mail, de mentira).</param>
    public async Task<PasswordCheck> CheckAsync(ApplicationUser? user, string? email, string? password)
    {
        password ??= "";
        if (user == null) return _ghosts.Check(email, password, _lockout.MaxFailedAccessAttempts, _lockout.DefaultLockoutTimeSpan);

        var locked = user.LockoutEnabled && user.LockoutEnd != null && user.LockoutEnd > DateTimeOffset.UtcNow;
        if (locked)
        {
            // Bloqueio por tentativas: nem confere a senha (senão dá para continuar chutando durante o bloqueio)
            if (user.BannedAt == null) return PasswordCheck.LockedOut;
            // Banido: o motivo só aparece para quem prova ser o dono da conta
            return await _users.CheckPasswordAsync(user, password) ? PasswordCheck.LockedOut : PasswordCheck.Wrong;
        }

        if (user.PasswordHash == null) _ghosts.BurnTime(password); // conta só do Google: gasta o mesmo tempo
        else if (await _users.CheckPasswordAsync(user, password))
        {
            if (user.AccessFailedCount > 0)
            {
                await _context.Users.Where(u => u.Id == user.Id).ExecuteUpdateAsync(s => s.SetProperty(u => u.AccessFailedCount, 0));
                user.AccessFailedCount = 0; // a cópia em memória acompanha: um UpdateAsync mais adiante não desfaz o zero
            }
            return PasswordCheck.Ok;
        }

        if (!user.LockoutEnabled) return PasswordCheck.Wrong;

        // Soma 1 no próprio banco: pedidos simultâneos nunca se atropelam
        await _context.Users.Where(u => u.Id == user.Id).ExecuteUpdateAsync(s => s.SetProperty(u => u.AccessFailedCount, u => u.AccessFailedCount + 1));
        var fails = await _context.Users.AsNoTracking().Where(u => u.Id == user.Id).Select(u => u.AccessFailedCount).SingleAsync();
        if (fails < _lockout.MaxFailedAccessAttempts) return PasswordCheck.Wrong;

        var until = (DateTimeOffset?)DateTimeOffset.UtcNow.Add(_lockout.DefaultLockoutTimeSpan);
        await _context.Users.Where(u => u.Id == user.Id)
            .ExecuteUpdateAsync(s => s.SetProperty(u => u.LockoutEnd, until).SetProperty(u => u.AccessFailedCount, 0));
        user.LockoutEnd = until;
        user.AccessFailedCount = 0;
        return PasswordCheck.LockedOut;
    }
}

/// <summary>
/// Contagem de falhas para e-mails SEM cadastro, na memória. Faz o e-mail inexistente se comportar como uma conta de verdade:
/// mesma demora na conferência da senha, mesmo número de tentativas até bloquear, mesma mensagem e mesma duração do bloqueio.
/// </summary>
public class GhostLockouts
{
    private sealed class Ghost { public int Fails; public DateTime? LockedUntil; public DateTime Last; }

    private readonly ConcurrentDictionary<string, Ghost> _map = new();
    private readonly PasswordHasher<ApplicationUser> _hasher = new();
    private readonly ApplicationUser _dummy = new() { UserName = "fantasma" };
    private readonly string _dummyHash;
    private int _operations;

    public GhostLockouts() => _dummyHash = _hasher.HashPassword(_dummy, "senha-de-mentira-" + Guid.NewGuid());

    /// <summary>Gasta o mesmo tempo que conferir uma senha de verdade.</summary>
    public void BurnTime(string password) => _hasher.VerifyHashedPassword(_dummy, _dummyHash, password);

    public PasswordCheck Check(string? email, string password, int max, TimeSpan span)
    {
        var key = (email ?? "").Trim().ToUpperInvariant();
        if (key.Length > 254) key = key[..254];

        var now = DateTime.UtcNow;
        var ghost = _map.GetOrAdd(key, _ => new Ghost());
        lock (ghost)
        {
            ghost.Last = now;
            if (ghost.LockedUntil > now) return PasswordCheck.LockedOut;
            if (ghost.LockedUntil != null) { ghost.LockedUntil = null; ghost.Fails = 0; } // o bloqueio acabou
        }

        BurnTime(password); // fora do bloqueio: é a parte lenta

        PasswordCheck result;
        lock (ghost)
        {
            ghost.Fails++;
            if (ghost.Fails >= max) { ghost.LockedUntil = now.Add(span); ghost.Fails = 0; result = PasswordCheck.LockedOut; }
            else result = PasswordCheck.Wrong;
        }

        if (Interlocked.Increment(ref _operations) % 500 == 0) Purge(now, span);
        return result;
    }

    /// <summary>Esquece e-mails que ninguém tentou há um tempo (a memória não cresce sem fim).</summary>
    private void Purge(DateTime now, TimeSpan span)
    {
        foreach (var (key, ghost) in _map)
            lock (ghost)
                if (now - ghost.Last > span + TimeSpan.FromMinutes(5)) _map.TryRemove(key, out _);
    }
}
