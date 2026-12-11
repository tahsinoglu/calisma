// "Claude'a gönder": tahtanın paketi gelen kutusuna (claude_requests + claude-inbox) düşer.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase, type ClaudeRequest } from "./supabase";
import { useWsId } from "./workspace";

const key = (boardId: string) => ["claudeRequests", boardId] as const;

/** Bu tahtanın gönderimleri (en yeni üstte). Açık iş varken sık yoklanır. */
export function useClaudeRequests(boardId: string) {
  return useQuery({
    queryKey: key(boardId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from("claude_requests")
        .select("*")
        .eq("board_id", boardId)
        .order("created_at", { ascending: false })
        .limit(20);
      if (error) throw error;
      return data as ClaudeRequest[];
    },
    refetchInterval: (q) =>
      (q.state.data as ClaudeRequest[] | undefined)?.some((r) => r.status === "sent" || r.status === "working") ? 30_000 : false,
    refetchOnWindowFocus: true,
  });
}

export function useSendToClaude(boardId: string) {
  const qc = useQueryClient();
  const ws = useWsId();
  return useMutation({
    mutationFn: async (v: {
      projectId: string;
      boardName: string;
      target: string;
      message: string;
      options: Record<string, unknown>;
      zip: Uint8Array;
    }) => {
      const id = crypto.randomUUID();
      const path = `${v.projectId}/${id}.zip`;
      const up = await supabase.storage
        .from("claude-inbox")
        .upload(path, new Blob([v.zip as BlobPart], { type: "application/zip" }), { contentType: "application/zip" });
      if (up.error) throw up.error;
      const { data, error } = await supabase
        .from("claude_requests")
        .insert({
          id,
          workspace_id: ws,
          project_id: v.projectId,
          board_id: boardId,
          board_name: v.boardName,
          target: v.target,
          message: v.message,
          options: v.options,
          package_path: path,
        })
        .select("*")
        .single();
      if (error) throw error;
      return data as ClaudeRequest;
    },
    onSuccess: (r) => qc.setQueryData<ClaudeRequest[]>(key(boardId), (old) => [r, ...(old ?? [])]),
    onSettled: () => qc.invalidateQueries({ queryKey: key(boardId) }),
  });
}

export function useSetClaudeStatus(boardId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, status }: { id: string; status: "cancelled" | "done" | "sent" }) => {
      const { error } = await supabase.from("claude_requests").update({ status }).eq("id", id);
      if (error) throw error;
    },
    onMutate: ({ id, status }) =>
      qc.setQueryData<ClaudeRequest[]>(key(boardId), (old) => old?.map((r) => (r.id === id ? { ...r, status } : r))),
    onSettled: () => qc.invalidateQueries({ queryKey: key(boardId) }),
  });
}

export const CLAUDE_STATUS_LABEL: Record<ClaudeRequest["status"], string> = {
  sent: "Gönderildi · sırada",
  working: "Claude üzerinde çalışıyor",
  done: "Tamamlandı",
  cancelled: "İptal edildi",
};

/** Herkese açık betik adresi (Supabase Storage, "claude-araclar" kovası; içinde gizli bilgi yok) */
const INBOX_SCRIPT =
  "https://cdyvutzblzepvwkjcwhg.supabase.co/storage/v1/object/public/claude-araclar/claude_inbox.py";

/** Claude oturumuna yapıştırılacak hazır talimat: paketi indirir, işi yapar, bitince tamamlandı işaretler */
export function claudePrompt(r: Pick<ClaudeRequest, "id" | "board_name" | "target">): string {
  const id = r.id.slice(0, 8);
  return [
    `musved'den iş paketi geldi: "${r.board_name}" (${r.target}, kimlik ${id}).`,
    "",
    "1) Paketi indir ve aç:",
    `curl -sf ${INBOX_SCRIPT} -o /tmp/claude_inbox.py && python3 /tmp/claude_inbox.py get ${id}`,
    "",
    "2) Açılan klasördeki notlar.md'yi ve görselleri incele. \"Claude'a not\" ve görevlerdeki istekleri bu depoda uygula, test et, commit'le.",
    "",
    "3) Bitince musved'de tamamlandı işaretle (bitirdiğin görevlerin kimlikleri notlar.md'de yazıyor):",
    `python3 /tmp/claude_inbox.py done ${id} --summary "kısa özet" --tasks gorev-kimlik-1,gorev-kimlik-2`,
    "",
    "Not: Betik api.supabase.com'a ortamdaki Supabase erişim token'ıyla bağlanır.",
  ].join("\n");
}
