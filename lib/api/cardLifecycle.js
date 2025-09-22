import { r, runQuery } from "@/lib/rethinkdb";

export async function cascadeDeleteCards(cardIds) {
  if (!Array.isArray(cardIds) || cardIds.length === 0) {
    return;
  }

  await runQuery(r.table("card_assignees").getAll(r.args(cardIds), { index: "card_id" }).delete());
  await runQuery(r.table("card_subtasks").getAll(r.args(cardIds), { index: "card_id" }).delete());
  await runQuery(r.table("card_tag_map").getAll(r.args(cardIds), { index: "card_id" }).delete());
  await runQuery(r.table("attachments").getAll(r.args(cardIds), { index: "card_id" }).delete());
  await runQuery(r.table("comments").getAll(r.args(cardIds), { index: "card_id" }).delete());
  await runQuery(
    r
      .table("notifications")
      .filter((row) => r.expr(cardIds).contains(row("card_id")))
      .delete()
  );
  await runQuery(r.table("cards").getAll(r.args(cardIds)).delete());
}
