using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace ArranjoFacil.API.Migrations
{
    /// <inheritdoc />
    public partial class AddLastUsernameChangeDate : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateTime>(
                name: "LastUsernameChangeDate",
                table: "AspNetUsers",
                type: "timestamp with time zone",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "LastUsernameChangeDate",
                table: "AspNetUsers");
        }
    }
}
