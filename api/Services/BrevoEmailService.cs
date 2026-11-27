using System.Net;
using System.Net.Http.Json;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;

namespace ArranjoFacil.API.Services;

public class BrevoEmailService : IEmailService
{
    private readonly HttpClient _httpClient;
    private readonly IConfiguration _configuration;
    private readonly ILogger<BrevoEmailService> _logger;

    public BrevoEmailService(HttpClient httpClient, IConfiguration configuration, ILogger<BrevoEmailService> logger)
    {
        _httpClient = httpClient;
        _configuration = configuration;
        _logger = logger;
    }

    public async Task SendEmailAsync(string toName, string toEmail, string subject, string htmlContent, CancellationToken cancellationToken = default)
    {
        var html = Wrap(subject, htmlContent);
        var payload = new SendEmailBrevoPayload
        {
            Sender = new SendEmailBrevoPayloadSender
            {
                Name = _configuration["SMTP:SenderName"]!,
                Email = _configuration["SMTP:SenderEmail"]!
            },
            To = new[] { new SendEmailBrevoPayloadTo { Name = toName, Email = toEmail } },
            HtmlContent = html,
            // Versão em texto puro: e-mails só com HTML pontuam pior nos filtros de spam
            TextContent = ToPlainText(htmlContent),
            Subject = subject,
            ReplyTo = string.IsNullOrWhiteSpace(_configuration["SMTP:ReplyTo"])
                ? null
                : new SendEmailBrevoPayloadSender { Email = _configuration["SMTP:ReplyTo"]!, Name = _configuration["SMTP:SenderName"]! },
        };

        using var request = new HttpRequestMessage(HttpMethod.Post, _configuration["SMTP:BaseUrl"]!);
        request.Headers.Add("api-key", _configuration["SMTP:ApiKey"]!);
        request.Headers.Add("accept", "application/json");
        request.Content = JsonContent.Create(payload);

        using var response = await _httpClient.SendAsync(request, cancellationToken);
        if (!response.IsSuccessStatusCode)
        {
            var body = await response.Content.ReadAsStringAsync(cancellationToken);
            // O detalhe vai só para o log do servidor, nunca para quem chamou a API
            _logger.LogError("Brevo recusou o e-mail ({Status}): {Body}", (int)response.StatusCode, body);
            throw new InvalidOperationException("Falha ao enviar e-mail.");
        }
    }

    /// <summary>Layout simples e consistente para todos os e-mails.</summary>
    private static string Wrap(string subject, string content)
    {
        if (content.Contains("<html", StringComparison.OrdinalIgnoreCase)) return content;
        return $"""
            <!doctype html>
            <html lang="pt-BR"><head><meta charset="utf-8"><title>{WebUtility.HtmlEncode(subject)}</title></head>
            <body style="margin:0;padding:24px;background:#f5f5f4;font-family:Arial,Helvetica,sans-serif;color:#111614">
              <div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:16px;padding:28px">
                <p style="margin:0 0 18px;font-size:18px;font-weight:bold">arranjo<span style="color:#0d9488">fácil</span></p>
                {content}
                <p style="margin:28px 0 0;font-size:12px;color:#6b7280">Você recebeu este e-mail porque tem uma conta no Arranjo Fácil. Se não foi você, ignore esta mensagem.</p>
              </div>
            </body></html>
            """;
    }

    private static string ToPlainText(string html)
    {
        var text = Regex.Replace(html, @"<a\s[^>]*href=['""]([^'""]+)['""][^>]*>(.*?)</a>", "$2 ($1)", RegexOptions.IgnoreCase | RegexOptions.Singleline);
        text = Regex.Replace(text, @"<(br|/p|/h\d|/div|/li)\s*/?>", "\n", RegexOptions.IgnoreCase);
        text = Regex.Replace(text, "<[^>]+>", "");
        text = WebUtility.HtmlDecode(text);
        return Regex.Replace(text, @"\n{3,}", "\n\n").Trim();
    }
}

public class SendEmailBrevoPayload
{
    [JsonPropertyName("sender")]
    public SendEmailBrevoPayloadSender Sender { get; set; } = null!;

    [JsonPropertyName("to")]
    public SendEmailBrevoPayloadTo[] To { get; set; } = Array.Empty<SendEmailBrevoPayloadTo>();

    [JsonPropertyName("htmlContent")]
    public string HtmlContent { get; set; } = string.Empty;

    [JsonPropertyName("textContent")]
    public string TextContent { get; set; } = string.Empty;

    [JsonPropertyName("subject")]
    public string Subject { get; set; } = string.Empty;

    [JsonPropertyName("replyTo")]
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
    public SendEmailBrevoPayloadSender? ReplyTo { get; set; }
}

public class SendEmailBrevoPayloadSender
{
    [JsonPropertyName("name")]
    public string Name { get; set; } = string.Empty;

    [JsonPropertyName("email")]
    public string Email { get; set; } = string.Empty;
}

public class SendEmailBrevoPayloadTo
{
    [JsonPropertyName("name")]
    public string Name { get; set; } = string.Empty;

    [JsonPropertyName("email")]
    public string Email { get; set; } = string.Empty;
}
