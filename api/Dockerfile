# Use the official ASP.NET Core runtime image
FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS base
WORKDIR /app
EXPOSE 80
EXPOSE 443
EXPOSE 8080

# Use the SDK image for building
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
ENTRYPOINT ["dotnet", "ArranjoFacil.API.dll"]
