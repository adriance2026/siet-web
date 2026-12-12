# Web

This project was generated using [Angular CLI](https://github.com/angular/angular-cli) version 21.2.24.

## Development server

To start a local development server, run:

```bash
ng serve
```

Once the server is running, open your browser and navigate to `http://localhost:4200/`. The application will automatically reload whenever you modify any of the source files.

## API and user accounts

The web app sends requests to the API URL in `public/siet-config.js`. Set the API service's `CORS_ORIGINS` to the public web origin and configure `ADMIN_USERNAME` and a unique `ADMIN_PASSWORD` (12–128 characters) before its first start. The API creates this initial administrator once; sign in with that account and use **Usuarios** to create additional accounts. Public registration is disabled.

Authentication uses an HttpOnly session cookie. Production cookies use `SameSite=None; Secure` so separate web and API origins can share the session; browsers must allow cross-site cookies. If they are blocked, serve the API through the web origin or configure both services on a same-site custom domain. Deploy the API over HTTPS, and configure `TRUST_PROXY_HOPS` only when the deployment's trusted proxy count is known.

The read-only report viewer is public by equipment ID and does not expose inventory, audit, user, or write endpoints. Anyone who knows or guesses an ID can view that equipment's report and maintenance history, so do not put confidential information in those report fields.

## Code scaffolding

Angular CLI includes powerful code scaffolding tools. To generate a new component, run:

```bash
ng generate component component-name
```

For a complete list of available schematics (such as `components`, `directives`, or `pipes`), run:

```bash
ng generate --help
```

## Building

To build the project run:

```bash
ng build
```

This will compile your project and store the build artifacts in the `dist/` directory. By default, the production build optimizes your application for performance and speed.

## Running unit tests

To execute unit tests with the [Vitest](https://vitest.dev/) test runner, use the following command:

```bash
ng test
```

## Running end-to-end tests

For end-to-end (e2e) testing, run:

```bash
ng e2e
```

Angular CLI does not come with an end-to-end testing framework by default. You can choose one that suits your needs.

## Additional Resources

For more information on using the Angular CLI, including detailed command references, visit the [Angular CLI Overview and Command Reference](https://angular.dev/tools/cli) page.
