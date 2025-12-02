namespace ArranjoFacil.API.Services;

public interface IEmailService
{
    Task SendEmailAsync(string toName, string toEmail, string subject, string htmlContent, CancellationToken cancellationToken = default);
}
