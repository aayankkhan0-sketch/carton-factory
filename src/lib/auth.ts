import { cache } from "react";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { prisma } from "@/lib/prisma";

export const getCurrentUser = cache(async () => {
  await connection();

  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) return null;

  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { factory: true },
  });

  if (!user || !user.isActive) return null;
  return user;
});
