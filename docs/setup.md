# Local setup and development

Start with the [installation instructions](../README.md#run-locally). The build creates `web/dist`. The Node.js server serves that folder and the API from the same address. It listens on the local loopback interface and is intended for a single user.

## Find your data

LandiBot creates a `LandiBot` folder containing `landibot.sqlite` in your account's application data directory.

| Platform | Default location |
| --- | --- |
| macOS | The Application Support folder in your user Library |
| Windows | The folder specified by `LOCALAPPDATA` |
| Linux | The folder specified by `XDG_DATA_HOME`, or `.local/share` in your home directory |

Stop the server before copying your database. Treat it as private. It can include travel dates, notes, and reservation details. Keep databases, environment files, and credentials out of Git.

To try the app with a temporary, in-memory database in a macOS or Linux shell, run the following command after building the web app.

```sh
LANDIBOT_DB_PATH=:memory: npm start --prefix server
```

Changes to that database disappear when the server stops. The browser may still retain local preferences or cached state. Use a fresh browser profile to test onboarding.

## Optional connections

| Feature | What to expect |
| --- | --- |
| Place discovery | The app can look up a destination through Open-Meteo and search OpenStreetMap data through Overpass. Wikidata and Wikimedia Commons supply additional place and image information. Results depend on network access and provider availability. |
| Google Maps | Add a browser key in the app's map settings to load the map. Restrict the key to the local site and the APIs you intend to use. The browser needs access to this key to load the Maps JavaScript API. |
| Email companion | Configure SMTP or Resend, verify the recipient address, and enable reminders for a confirmed trip. Delivery requires the local server to be running. Your email provider receives the messages. |
| MAH | The local planner works without MAH. To use it, configure an existing MAH project and executable as described below. Live task submissions can include the destination, trip length, and travel preferences. |

The server uses the operating system's credential store for the key that protects saved provider secrets. If that store is unavailable, you can supply a stable `LANDIBOT_MASTER_KEY` through the server environment before saving credentials. Use 32 random bytes encoded as Base64. Keep the key separate from the database. Switching keys can make saved credentials unreadable.

## Server configuration

Set these variables in the environment that starts the server. All are optional.

| Variable | Purpose |
| --- | --- |
| `LANDIBOT_PORT` | Changes the HTTP port from `48180`. Use the same port in your browser. |
| `LANDIBOT_DB_PATH` | Selects a SQLite file or the special value `:memory:`. |
| `MAH_PROJECT_ROOT` | Identifies an existing project containing `.mah-project/project.json`. |
| `MAH_BINARY` | Selects the MAH executable. Otherwise the adapter looks for `mah` on the system path. |
| `MAH_LIVE_TASKS` | Set to `1` to submit read-only tasks to the configured MAH project. Leave unset for local planning. |

## Change the interface

For a frontend preview with sample data and browser storage, run `npm run dev --prefix web` and open [the Vite development server](http://127.0.0.1:5173). This preview uses the mock API by default. To test the interface against the local server, start the server separately and add the following line to `web/.env.local` before starting Vite.

```dotenv
VITE_API_BASE_URL=http://127.0.0.1:48180
```

Vite bundles client environment values into the web app. Never store secrets in a `VITE_` variable. Remove the override before building for the default same-origin setup.

## Run checks

Install both sets of dependencies first. The server and frontend share TypeScript modules.

```sh
npm run typecheck --prefix server
npm test --prefix server
npm test --prefix web
npm run build --prefix web
```

If the page does not open, check that the server is still running and visit [the health endpoint](http://127.0.0.1:48180/api/v1/health). If it reports `"ready": true` but the home page is missing, rebuild the web app from the repository root and refresh the page.
