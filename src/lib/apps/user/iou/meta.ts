import type { AppMeta } from "$lib/core/api";

export default {
  description: "Keep track of money you lend and borrow, person by person, and see who owes whom.",
  keywords: ["iou", "loan", "debt", "lend", "borrow", "owe", "money", "ledger", "split", "settle up", "friends"],
  pitch: {
    problem: "Small loans between friends are easy to forget, on both sides.",
    solution: "Note what you gave and got from each person, and see at a glance who owes whom.",
  },
  example: "see how much Ana still owes you",
} satisfies AppMeta;
