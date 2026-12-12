const HOME_DRAFT_KEY = "higheq:home_draft_v1";

export interface HomeReplyDraft {
  autoGenerate?: boolean;
  chatContent?: string;
  roleBackground?: string;
  userIntent?: string;
  mode?: "reply" | "rewrite";
  draftReply?: string;
  personProfileId?: string;
}

export function saveHomeReplyDraft(draft: HomeReplyDraft): void {
  try {
    sessionStorage.setItem(HOME_DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // ignore storage quota errors
  }
}

export function consumeHomeReplyDraft(): HomeReplyDraft | null {
  try {
    const raw = sessionStorage.getItem(HOME_DRAFT_KEY);
    if (!raw) return null;
    sessionStorage.removeItem(HOME_DRAFT_KEY);
    const parsed = JSON.parse(raw) as HomeReplyDraft;
    if (!parsed || (typeof parsed.chatContent !== "string" && typeof parsed.draftReply !== "string")) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
