using System.Collections;
using System.Reflection;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;

namespace ArranjoFacil.API.Services;

/// <summary>
/// Recusa (400) qualquer texto com o caractere nulo (\0) em parâmetros de URL, de rota e no corpo.
/// O PostgreSQL não aceita esse byte em texto: sem este filtro, uma busca com "%00" ou um e-mail com "\u0000"
/// chegava ao banco e virava erro 500.
/// </summary>
public class RejectNulCharactersFilter : IActionFilter
{
    public void OnActionExecuting(ActionExecutingContext context)
    {
        foreach (var argument in context.ActionArguments.Values)
        {
            if (!ContainsNul(argument, 0)) continue;
            context.Result = new BadRequestObjectResult("O texto enviado contém caracteres inválidos.");
            return;
        }
    }

    public void OnActionExecuted(ActionExecutedContext context) { }

    private static bool ContainsNul(object? value, int depth)
    {
        if (value == null || depth > 4) return false;
        if (value is string text) return text.Contains('\0');

        var type = value.GetType();
        if (type.IsPrimitive || type.IsEnum || value is Guid or DateTime or DateTimeOffset or decimal or TimeSpan or IFormFile or Stream) return false;

        if (value is IEnumerable items)
        {
            foreach (var item in items)
                if (ContainsNul(item, depth + 1)) return true;
            return false;
        }

        foreach (var property in type.GetProperties(BindingFlags.Public | BindingFlags.Instance))
        {
            if (property.GetIndexParameters().Length > 0 || !property.CanRead) continue;
            if (property.PropertyType.IsValueType && property.PropertyType != typeof(string)) continue;
            if (ContainsNul(property.GetValue(value), depth + 1)) return true;
        }
        return false;
    }
}
