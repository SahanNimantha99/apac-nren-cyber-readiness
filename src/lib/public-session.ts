import "server-only";
import { cache } from "react";
import { accountFor } from "./public-navigation";
import { getCurrentUser } from "./session";

export const getPublicAccount = cache(async () => accountFor(await getCurrentUser()));
