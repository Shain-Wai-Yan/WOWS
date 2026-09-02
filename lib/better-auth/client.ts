"use client";

import { createAuthClient } from "better-auth/react";

/** Same-origin Better Auth client; its session store is shared by all consumers. */
export const authClient = createAuthClient();
