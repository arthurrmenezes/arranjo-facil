# Imagem de execução: ASP.NET Core 10
FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS base
WORKDIR /app
# A imagem já escuta na porta 8080 (ASPNETCORE_HTTP_PORTS) e traz o usuário "app" sem privilégios.
# Portas abaixo de 1024 exigiriam root, por isso só a 8080 é exposta.
EXPOSE 8080

# Imagem de build: SDK 10
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src
COPY ["ArranjoFacil.API.csproj", "./"]
RUN dotnet restore "ArranjoFacil.API.csproj"
COPY . .
WORKDIR "/src/."
RUN dotnet build "ArranjoFacil.API.csproj" -c Release -o /app/build

FROM build AS publish
RUN dotnet publish "ArranjoFacil.API.csproj" -c Release -o /app/publish /p:UseAppHost=false

FROM base AS final
WORKDIR /app
COPY --from=publish /app/publish .
# Roda sem root: se alguém explorar uma falha da API, não ganha controle total do container.
# A API só lê os próprios arquivos e não grava nada em disco, então não precisa de mais permissões.
USER $APP_UID
ENTRYPOINT ["dotnet", "ArranjoFacil.API.dll"]
