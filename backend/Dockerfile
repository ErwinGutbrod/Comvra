# Build from the repository root, which has dotnet-tools.json:
# docker build -f backend/Dockerfile --target api .

FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /source
COPY dotnet-tools.json ./
RUN dotnet tool restore
COPY backend/Directory.Build.props backend/
COPY backend/src/Comvra.Api/Comvra.Api.csproj backend/src/Comvra.Api/
RUN dotnet restore backend/src/Comvra.Api
COPY backend/src backend/src
RUN dotnet publish backend/src/Comvra.Api --no-restore --configuration Release --output /api

FROM build AS build-migrations
# The tool starts the API's code, which needs a password, but doesn't connect to a database.
RUN POSTGRES_PASSWORD=unused dotnet ef migrations bundle --project backend/src/Comvra.Api \
    --configuration Release --output /migrations/apply-migrations

# Applies the missing migrations and ends.
FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS migrations
WORKDIR /app
COPY --from=build-migrations /migrations ./
USER $APP_UID
ENTRYPOINT ["./apply-migrations"]

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS api
WORKDIR /app
COPY --from=build /api ./
# Not ASPNETCORE_URLS, because appsettings.json has priority over it.
ENV URLS=http://+:8080 ASPNETCORE_HTTP_PORTS=
EXPOSE 8080
USER $APP_UID
ENTRYPOINT ["dotnet", "Comvra.Api.dll"]
