using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ArranjoFacil.API.Migrations
{
    /// <inheritdoc />
    public partial class AddViewsToMusic : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "Views",
                table: "Musics",
                type: "integer",
                nullable: false,
                defaultValue: 0);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "Views",
                table: "Musics");
        }
    }
}
