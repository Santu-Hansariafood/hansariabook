import assert from "node:assert/strict";
import test from "node:test";
import {
  readSupportTicketInput,
  readSupportTicketStatus,
} from "./supportTicketValidation";

const throwsWithMessage = (operation: () => unknown, message: string) =>
  assert.throws(operation, (error: { message?: string }) =>
    error.message?.includes(message),
  );

test("validates computer and printer issue tickets", () => {
  assert.deepEqual(
    readSupportTicketInput({
      issueType: "PRINTER",
      title: "Printer is offline",
      description: "The printer on the second floor is not connecting.",
    }),
    {
      issueType: "PRINTER",
      title: "Printer is offline",
      description: "The printer on the second floor is not connecting.",
      assetId: "",
    },
  );
  assert.equal(
    readSupportTicketInput({
      issueType: "COMPUTER_SYSTEM",
      title: "Computer will not start",
      description: "The assigned computer powers off immediately.",
      assetId: "asset-id",
    }).assetId,
    "asset-id",
  );
});

test("rejects incomplete tickets and unsupported statuses", () => {
  throwsWithMessage(
    () =>
      readSupportTicketInput({
        issueType: "NETWORK",
        title: "Issue",
        description: "An issue with a device.",
      }),
    "Issue type must be",
  );
  throwsWithMessage(
    () =>
      readSupportTicketInput({
        issueType: "PRINTER",
        title: "Bad",
        description: "short",
      }),
    "Issue title must be",
  );
  throwsWithMessage(
    () => readSupportTicketStatus("UNKNOWN"),
    "Status must be",
  );
});
