# Implementation Plan - Backend (.NET 8)

## Goal Description
Develop a complete .NET 8 Web API backend to replace the current frontend mock data. The backend will handle Authentication, Cifras, Playlists, Feed, and User management, utilizing Entity Framework Core and ASP.NET Identity.

## User Review Required
> [!IMPORTANT]
> The frontend `useStore` will be refactored to consume this API. While the *visual interface* will remain identical, the *data source* will switch from local storage to the backend.

## Architecture
- **Framework**: .NET 8 Web API
- **Database**: SQLite (for ease of local development) or PostgreSQL. *Defaulting to SQLite for zero-config setup unless requested otherwise.*
- **ORM**: Entity Framework Core
- **Auth**: ASP.NET Core Identity + JWT Bearer
- **Structure**:
    - `Cifra.API`: Main project
    - `Models`: Entities (User, Cifra, Playlist, FeedPost)
    - `Data`: DbContext, Migrations, Repositories
    - `Services`: Business logic
    - `Controllers`: API Endpoints
    - `DTOs`: Data Transfer Objects

## Proposed Changes

### 1. Backend Project Setup
- Create `api/` directory.
- Initialize `dotnet new webapi`.
- Install NuGet packages:
    - `Microsoft.EntityFrameworkCore.Sqlite`
    - `Microsoft.EntityFrameworkCore.Tools`
    - `Microsoft.AspNetCore.Identity.EntityFrameworkCore`
    - `Microsoft.AspNetCore.Authentication.JwtBearer`

### 2. Domain Models & Database
- **User**: Extends `IdentityUser`. Adds `Name`, `Bio`, `Avatar`.
- **Cifra**: `Id`, `Title`, `Artist`, `Content`, `Key`, `Visibility`, `AuthorId`.
- **Playlist**: `Id`, `Title`, `Description`, `AuthorId`, `Tracks` (Many-to-Many with Cifra).
- **FeedPost**: `Id`, `Content`, `AuthorId`, `RelatedCifraId`, `RelatedPlaylistId`.
- **Favorites**: Many-to-Many relationship between User and Cifra.

### 3. Authentication
- Implement `AuthController`:
    - `POST /auth/register`: Create user.
    - `POST /auth/login`: Issue JWT + Refresh Token.
    - `POST /auth/refresh`: Rotate tokens.
    - `GET /auth/me`: Get current user profile.

### 4. Feature Endpoints
- **CifrasController**:
    - `GET /cifras`: List with pagination, search, filters (mine, favorites).
    - `GET /cifras/{id}`: Detail.
    - `POST /cifras`: Create.
    - `PUT /cifras/{id}`: Update.
    - `DELETE /cifras/{id}`: Delete.
    - `POST /cifras/{id}/favorite`: Toggle favorite.
- **PlaylistsController**: CRUD + `POST /playlists/{id}/tracks`.
- **FeedController**: List + Create.

### 5. Frontend Integration
#### [MODIFY] [useStore.ts](file:///c:/Users/Arthur%20Menezes/Documents/Arthur/Desenvolvimento/cifra/src/store/useStore.ts)
- Replace `persist` (localStorage) with API calls.
- Implement `fetch` or `axios` logic within actions.
- Handle JWT storage in `localStorage` (just the token).

## Verification Plan
### Automated Tests
- Run backend unit tests (if requested, otherwise manual testing via Swagger).
### Manual Verification
- **Swagger UI**: Verify all endpoints work.
- **Frontend**:
    - Login/Register flow.
    - Create Cifra -> Verify it appears in list.
    - Favorite Cifra -> Verify persistence.
    - Create Playlist -> Verify tracks.
