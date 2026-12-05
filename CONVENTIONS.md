# Coding conventions

The guides in `docs/agent-guides/` are the instructions Anything's own agent followed when it built this app, copied word for word except for the parts that only applied inside Anything. Read the ones that cover the code you are changing before you change it. If a guide conflicts with the user's request, the request wins.

- [Web app](docs/agent-guides/web.md): pages, components, React, styling and API routes.
- [Database](docs/agent-guides/database.md): querying PostgreSQL with the `sql` helper.
- [Sign-in](docs/agent-guides/auth.md): Better Auth on web and mobile, and what must keep working as shipped.
- [Mobile app](docs/agent-guides/mobile.md): Expo Router screens, tabs, layouts, keyboard and dark mode.

Reading them:

- They speak to the agent that built the app ("you"), and "the user" is the app’s owner.
- Where a guide names one of Anything’s agent tools (for example `app_store_connect__create_subscription` or `mobile_in_app_purchase__sync_status`), do that step yourself in App Store Connect, RevenueCat or the relevant service, or ask the user to.
- Where a guide says something was set up for the app, it is now in this codebase and in the user’s own accounts. `MIGRATION.md` explains which.
