using System.Collections.Concurrent;

namespace ArranjoFacil.API.Services;

/// <summary>
/// Limita quantos e-mails a plataforma manda para o MESMO endereço (por hora e por dia).
/// Sem isso, quem usa vários IPs consegue encher a caixa de alguém e gastar a cota diária do Brevo
/// (o que derrubaria os e-mails de confirmação e de senha de todo mundo).
///
/// O endereço é "normalizado" antes de contar: maiúsculas, "+tag" e, no Gmail, os pontos não mudam a caixa
/// de entrada, então "t.uts+1@gmail.com" e "tuts@gmail.com" contam como o mesmo destinatário.
/// O controle fica na memória: reiniciar a API zera as contagens, o que é aceitável para uma única instância.
/// </summary>
public class EmailThrottle
{
    private readonly ConcurrentDictionary<string, Queue<DateTime>> _sent = new();
    private readonly IConfiguration _config;
    private int _operations;

    public EmailThrottle(IConfiguration config) => _config = config;

    /// <summary>E-mails por hora para o mesmo endereço ("EmailThrottle:PerHour").</summary>
    public int PerHour => _config.GetValue("EmailThrottle:PerHour", 5);

    /// <summary>E-mails por dia para o mesmo endereço ("EmailThrottle:PerDay").</summary>
    public int PerDay => _config.GetValue("EmailThrottle:PerDay", 12);

    /// <summary>Forma comparável do endereço: o que entrega na mesma caixa de entrada vira a mesma chave.</summary>
    public static string Canonical(string? email)
    {
        if (string.IsNullOrWhiteSpace(email)) return "";
        var e = email.Trim().ToLowerInvariant();
        var at = e.LastIndexOf('@');
        if (at <= 0 || at == e.Length - 1) return e;

        var local = e[..at];
        var domain = e[(at + 1)..];
        var plus = local.IndexOf('+');
        if (plus > 0) local = local[..plus];
        if (domain is "gmail.com" or "googlemail.com")
        {
            domain = "gmail.com";
            local = local.Replace(".", "");
        }
        return $"{local}@{domain}";
    }

    /// <summary>Pode mandar mais um e-mail para este endereço? Se sim, já conta como enviado.</summary>
    public bool TryAcquire(string? email)
    {
        var key = Canonical(email);
        return key.Length > 0 && TryAcquireKey(key, PerHour, PerDay);
    }

    /// <summary>Mesma regra para qualquer chave (ex.: "user:{id}" para pedidos de uma conta logada).</summary>
    public bool TryAcquireKey(string key, int perHour, int perDay)
    {
        var now = DateTime.UtcNow;
        var queue = _sent.GetOrAdd(key, _ => new Queue<DateTime>());
        lock (queue)
        {
            while (queue.Count > 0 && now - queue.Peek() > TimeSpan.FromDays(1)) queue.Dequeue();
            var lastHour = queue.Count(t => now - t <= TimeSpan.FromHours(1));
            if (lastHour >= perHour || queue.Count >= perDay) return false;
            queue.Enqueue(now);
        }

        if (Interlocked.Increment(ref _operations) % 500 == 0) Purge(now);
        return true;
    }

    /// <summary>Esquece endereços que não receberam nada no último dia (evita a memória crescer sem fim).</summary>
    private void Purge(DateTime now)
    {
        foreach (var (key, queue) in _sent)
        {
            lock (queue)
            {
                while (queue.Count > 0 && now - queue.Peek() > TimeSpan.FromDays(1)) queue.Dequeue();
                if (queue.Count == 0) _sent.TryRemove(key, out _);
            }
        }
    }
}
