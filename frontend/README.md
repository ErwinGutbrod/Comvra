# Frontend

The Convra web app: React, Vite and TypeScript, with its tests. API code belongs in `backend/`.

## Requirements

Node 22.22.2 or later in 22, 24.15 or later in 24, or 26 or later. For a new installation, use Node 26.

## Commands

Run them from the `frontend/` folder.

| Task                                                         | Command            |
| ------------------------------------------------------------ | ------------------ |
| Install, once after cloning and when dependencies change     | `npm ci`           |
| Start                                                        | `npm start`        |
| Build into `dist/`                                           | `npm run build`    |
| Test                                                         | `npm test`         |
| Test with coverage; the full report is `coverage/index.html` | `npm run coverage` |
| Check lint and format                                        | `npm run check`    |
| Fix lint and format                                          | `npm run fix`      |

The app opens at `http://localhost:5173`. The start command doesn't open a browser. If the port is in use, it stops with an error.

If PowerShell blocks `npm`, use `npm.cmd` instead, for example `npm.cmd start`.

## Inventory list

The page shows the products with their total quantity, 20 per page. Select a product's name to see its description and entries below it, and select it again to close them. Numbers and dates use the format of the browser's language. The page doesn't update by itself; reload it to see new data.

| Situation               | Products                          | Entries                          |
| ----------------------- | --------------------------------- | -------------------------------- |
| Waiting                 | Loading products…                 | Loading entries…                 |
| Nothing to show         | There are no products yet.        | This product has no entries.     |
| Error                   | The products could not be loaded. | The entries could not be loaded. |
| The product was deleted | -                                 | This product no longer exists.   |

An error means that the API failed, or gave no valid answer within 5 seconds. To solve it:

1. Start the database and the API, and apply the migrations; see [backend/README.md](../backend/README.md).
2. Open `http://localhost:5173/api/health`. "Healthy" means that the API reaches the database, but not that the migrations are applied.
3. Look at the API log, which has the reason.
4. Press "Try again".

For example data, see "Tables" in [backend/README.md](../backend/README.md).

## Settings

| Variable  | Default                 | Rules                                                                                                                                                                                                                                                                                                        |
| --------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `API_URL` | `http://localhost:5080` | Read when the app starts. The environment has priority over `frontend/.env.local`, which has priority over the default. A value that is empty, or isn't a valid `http://` or `https://` address, stops the start command with an error that names `API_URL`. An empty value never falls back to the default. |

To change it, run `cp .env.example .env.local`, which works in PowerShell and Linux, edit the copy and restart the app.

The browser calls `/api/...` on the app's own address, and the development server removes `/api` and forwards the rest to `API_URL`. The built files need a server with the same rule, which CVRA-22 adds.

Never put secrets in variables that start with `VITE_`: Vite copies them into the public JavaScript.
