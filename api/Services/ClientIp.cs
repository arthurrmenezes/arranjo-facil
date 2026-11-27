using System.Net;

namespace ArranjoFacil.API.Services;

/// <summary>
/// IP real de quem fez a requisição.
///
/// Em produção a API fica atrás do Cloudflare (Render). O Cloudflare sempre sobrescreve o cabeçalho
/// CF-Connecting-IP com o IP verdadeiro do visitante, então ele não pode ser forjado pelo cliente.
/// O X-Forwarded-For NÃO é usado: o primeiro valor dele é escolhido por quem faz a requisição.
///
/// Fora do Cloudflare (localhost), usa o IP da conexão. Para desligar a confiança no cabeçalho,
/// configure "Network:TrustCloudflare" = false.
/// </summary>
public static class ClientIp
{
    public static string Get(HttpContext ctx)
    {
        var config = ctx.RequestServices.GetService<IConfiguration>();
        var trustCloudflare = config?.GetValue("Network:TrustCloudflare", true) ?? true;

        if (trustCloudflare)
        {
            var cf = ctx.Request.Headers["CF-Connecting-IP"].ToString();
            if (!string.IsNullOrEmpty(cf) && IPAddress.TryParse(cf.Trim(), out var ip))
                return ip.ToString();
        }

        return ctx.Connection.RemoteIpAddress?.ToString() ?? "unknown";
    }
}
