using ArranjoFacil.API.Data;
using Microsoft.EntityFrameworkCore;

namespace ArranjoFacil.API.Tests;

public class MigrationTests
{
    /// <summary>
    /// O PostgreSQL de produção aplica as migrações ao subir. Se o modelo mudou e a migração não foi criada
    /// (ou o snapshot ficou diferente), o EF se recusa a iniciar. Este teste pega isso no CI, antes do deploy.
    /// Não conecta em banco nenhum: só compara o modelo atual com o snapshot das migrações.
    /// </summary>
    [Fact]
    public void Modelo_atual_bate_com_as_migracoes()
    {
        var options = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseNpgsql("Host=nao-existe.test;Database=x;Username=x;Password=x")
            .Options;

        using var db = new ApplicationDbContext(options);

        Assert.False(db.Database.HasPendingModelChanges(),
            "O modelo tem mudanças sem migração. Crie uma migração (ou corrija o snapshot) antes de publicar.");
    }
}
