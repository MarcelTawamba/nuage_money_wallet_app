# Gemini Assistant Guide

This file provides guidance to the Gemini assistant when working with this repository. It summarizes the project's architecture, conventions, and key technology choices.

## Monorepo Structure

This is a Yarn Workspaces monorepo with the following packages:

-   `/web`: The main web application (React, Vite).
-   `/mobile`: The future React Native mobile application.
-   `/shared`: Shared utilities, hooks, and code between the web and mobile apps.

## Web Application Guidelines

The following guidelines are based on the original `web/CLAUDE.md` and should be strictly followed when modifying the `/web` workspace.

### Technology Stack & Versions
-   **React**: 18
-   **Build Tool**: Vite
-   **UI**: Material-UI v4 (do NOT use v5)
-   **State Management**: React Query v3 (do NOT upgrade) and React Context. Migrating away from Redux.
-   **Forms**: React Hook Form v7 (do NOT upgrade). Older forms use Formik.
-   **Routing**: React Router v5

### Key Architectural Patterns
-   **State Management**: Avoid adding new Redux code.
-   **Styling**: Use the `makeStyles` hook from Material-UI v4.
-   **Translations**: Use the `useI18Language` hook and translation IDs. Do not hardcode user-facing strings.
-   **Loading States**: Use `Skeleton`, `Spinner`, or `CircularProgress` components. Do not use plain text like "Loading...".
-   **Routing**: New screens must be registered in several files. See `web/CLAUDE.md` for details.

*For more detailed guidelines, refer to `web/CLAUDE.md`.*
