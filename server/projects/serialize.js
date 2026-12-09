export function serializeJoinRequest(document) {
  const fields = document.fields || {};
  const fieldValue = (name) => fields[name]?.stringValue || "";
  return {
    id: document.name?.split("/").pop() || "",
    projectId: fieldValue("projectId"),
    projectTitle: fieldValue("projectTitle"),
    requesterUid: fieldValue("requesterUid"),
    note: fieldValue("note"),
    status: fieldValue("status"),
    createdAt: fields.createdAt?.timestampValue || null,
  };
}
