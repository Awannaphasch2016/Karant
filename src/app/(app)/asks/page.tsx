import { redirect } from "next/navigation";

/*
  `/asks` listed one table. `/waiting` lists every workflow that has stopped for
  a person — an open ask is one of three reasons. The per-ask page at
  `/asks/[id]` is untouched; only the list moved.
*/
export default function AsksPage() {
  redirect("/waiting");
}
