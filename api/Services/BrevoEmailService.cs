using System.Net.Http.Json;
using System.Text.Json.Serialization;

namespace ArranjoFacil.API.Services;

public class BrevoEmailService : IEmailService
{
    private readonly HttpClient _httpClient;
    private readonly IConfiguration _configuration;

    public BrevoEmailService(HttpClient httpClient, IConfiguration configuration)
    {
        _httpClient = httpClient;
        _configuration = configuration;
    }

    public async Task SendEmailAsync(string toName, string toEmail, string subject, string htmlContent, CancellationToken cancellationToken = default)
    {
        var payload = new SendEmailBrevoPayload
        {
            Sender = new SendEmailBrevoPayloadSender
            {
                Name = _configuration["SMTP:SenderName"]!,
                Email = _configuration["SMTP:SenderEmail"]!
            },
            To = new[]
            {
                new SendEmailBrevoPayloadTo
                {
                    Name = toName,
                    Email = toEmail
                }
            },
            HtmlContent = htmlContent,
            Subject = subject
        };

        var request = new HttpRequestMessage(HttpMethod.Post, _configuration["SMTP:BaseUrl"]!);

        request.Headers.Add("api-key", _configuration["SMTP:ApiKey"]!);
        request.Headers.Add("accept", "application/json");

        request.Content = JsonContent.Create(payload);

        var response = await _httpClient.SendAsync(request, cancellationToken);

        var responseString = await response.Content.ReadAsStringAsync(cancellationToken);

        if (!response.IsSuccessStatusCode)
        {
            throw new InvalidOperationException($"Erro ao enviar email: {responseString}");
        }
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

    [JsonPropertyName("subject")]
    public string Subject { get; set; } = string.Empty;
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
