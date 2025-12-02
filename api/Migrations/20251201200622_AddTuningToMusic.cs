using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ArranjoFacil.API.Migrations
{
    /// <inheritdoc />
    public partial class AddTuningToMusic : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "Tuning",
                table: "Musics",
                type: "text",
                nullable: false,
                defaultValue: "");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "Tuning",
                table: "Musics");
        }
    }
}
