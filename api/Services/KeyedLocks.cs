namespace ArranjoFacil.API.Services;

/// <summary>
/// Fila por chave: dois pedidos com a mesma chave (o mesmo usuário, o mesmo e-mail) nunca rodam o trecho protegido
/// ao mesmo tempo. Resolve as corridas "conferir e depois gravar" (limite diário, denúncia repetida, cadastro duplicado).
///
/// Funciona dentro de UMA instância da API (o caso atual). Com várias instâncias seria preciso um bloqueio no banco.
/// Usa um número fixo de "faixas": chaves diferentes podem dividir a mesma faixa e esperar um pouco, mas nunca se travam,
/// desde que cada pedido pegue apenas UM bloqueio por vez.
/// </summary>
public class KeyedLocks
{
    private readonly SemaphoreSlim[] _stripes = Enumerable.Range(0, 256).Select(_ => new SemaphoreSlim(1, 1)).ToArray();

    public async Task<IDisposable> AcquireAsync(string key)
    {
        var stripe = _stripes[(uint)key.GetHashCode() % (uint)_stripes.Length];
        await stripe.WaitAsync();
        return new Releaser(stripe);
    }

    private sealed class Releaser : IDisposable
    {
        private SemaphoreSlim? _stripe;
        public Releaser(SemaphoreSlim stripe) => _stripe = stripe;
        public void Dispose() => Interlocked.Exchange(ref _stripe, null)?.Release();
    }
}
