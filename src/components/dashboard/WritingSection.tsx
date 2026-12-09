"use client";

import { BookDialog } from "./BookDialog";
import { WorldDialog } from "./WorldDialog";
import { prepareEditorBlocks } from "@/lib/editor-formatting";
import { sanitizeHtml, textToHtml } from "@/lib/html";
import { ApiError, apiRequest } from "@/lib/api";
import {
  useWorkspaceSection,
  useWorkspaceConflict,
  useWorkspaceSync,
} from "./WorkspaceProvider";
import { useAuthenticatedUser } from "@/components/auth/AuthGuard";
import React, { useState, useEffect, useRef } from "react";
import {
  chapterStatusLabels,
  createStory,
  loadWritingProjects,
  saveChapter,
  type Chapter,
  type WritingProject,
} from "@/lib/writing-api";
import {
  Feather,
  Maximize2,
  Minimize2,
  Bold,
  Italic,
  Underline,
  Heading1,
  Heading2,
  Quote,
  List,
  Download,
  Copy,
  Check,
  Type,
  Clock,
  FileText,
  Sliders,
  Send,
  BookOpen,
  FolderOpen,
  PlusCircle,
  RefreshCw,
  Indent,
  FileDown,
  Share2,
} from "lucide-react";

export function WritingSpace({
  initialChapter,
  initialStoryId,
}: {
  initialChapter?: Chapter;
  initialStoryId?: string;
}) {
  type Recovery = {
    content?: string;
    title?: string;
    projectId?: string;
    chapterId?: string;
    chapterRevision?: number;
    status?: Chapter["status"];
    type?: "chapter" | "draft";
  };
  const [remoteRecovery, setRemoteRecovery] = useWorkspaceSection<Recovery>(
    "writing",
    {},
  );
  const user = useAuthenticatedUser()!;
  const workspaceConflict = useWorkspaceConflict("writing");
  const flushWorkspace = useWorkspaceSync();
  const [resolvingRecovery, setResolvingRecovery] = useState(false);
  const recoveryKey = `capitulando:${user.id}:writing`;
  const [recovered] = useState<Recovery>(() => {
    try {
      const local: Recovery = JSON.parse(
        localStorage.getItem(recoveryKey) || "{}",
      );
      return local.content || local.chapterId || local.status
        ? local
        : remoteRecovery;
    } catch {
      return remoteRecovery;
    }
  });
  const hasRecovery = Boolean(
    recovered.content || recovered.chapterId || recovered.status,
  );
  const openedChapter = hasRecovery ? undefined : initialChapter;
  const [chapterToOpen, setChapterToOpen] = useState(() =>
    hasRecovery &&
    initialChapter &&
    (recovered.chapterId !== initialChapter.id ||
      recovered.projectId !== initialChapter.storyId)
      ? initialChapter
      : undefined,
  );
  const [content, setContent] = useState(() =>
    openedChapter
      ? sanitizeHtml(openedChapter.content)
      : recovered.content || "",
  );
  const [title, setTitle] = useState(
    openedChapter?.title || recovered.title || "Novo Capítulo",
  );

  const [projects, setProjects] = useState<WritingProject[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState(
    openedChapter?.storyId || recovered.projectId || initialStoryId || "",
  );
  const [loadingProjects, setLoadingProjects] = useState(true);
  const [apiError, setApiError] = useState("");
  const [exportType, setExportType] = useState<"chapter" | "draft">(
    openedChapter?.status === "DRAFT" ? "draft" : recovered.type || "chapter",
  );
  const [editingItemId, setEditingItemId] = useState<string | null>(
    openedChapter?.id || recovered.chapterId || null,
  );
  const [editingRevision, setEditingRevision] = useState<number | undefined>(
    openedChapter?.revision ?? recovered.chapterRevision,
  );
  const [selectedStatus, setSelectedStatus] = useState<
    Chapter["status"] | undefined
  >(
    openedChapter?.status ??
      (recovered.type === "draft" && !recovered.chapterId
        ? "DRAFT"
        : recovered.status),
  );
  const project = projects.find((item) => item.id === selectedProjectId);
  const storedChapter =
    project?.chapters.find((item) => item.id === editingItemId) ??
    project?.drafts.find((item) => item.id === editingItemId);
  const chapterStatus =
    selectedStatus ??
    storedChapter?.status ??
    (exportType === "draft" ? "DRAFT" : "IN_REVIEW");

  useEffect(() => {
    loadWritingProjects()
      .then((loadedProjects) => {
        setProjects(loadedProjects);
        const recoveredProject = loadedProjects.find(
          (project) => project.id === recovered.projectId,
        );
        if (!recovered.projectId && !openedChapter)
          setSelectedProjectId(
            loadedProjects.find((project) => project.id === initialStoryId)
              ?.id ||
              loadedProjects[0]?.id ||
              "",
          );
        if (recovered.projectId && !recoveredProject)
          setApiError(
            "O livro da recuperação não está disponível. Escolha um livro para salvar o texto recuperado.",
          );
        if (
          recovered.chapterId &&
          recoveredProject &&
          ![...recoveredProject.chapters, ...recoveredProject.drafts].some(
            (item) => item.id === recovered.chapterId,
          )
        ) {
          setEditingItemId(null);
          setEditingRevision(undefined);
          setExportType("draft");
          setSelectedStatus("DRAFT");
        }
      })
      .catch((error: unknown) =>
        setApiError(
          error instanceof Error
            ? error.message
            : "Não foi possível carregar seus projetos.",
        ),
      )
      .finally(() => setLoadingProjects(false));
  }, [recovered.projectId, recovered.chapterId, openedChapter, initialStoryId]);
  const [chapterConflict, setChapterConflict] = useState(false);

  const [isNewModalOpen, setIsNewModalOpen] = useState(false);

  const [isSaved, setIsSaved] = useState(!hasRecovery);
  const inFlight = useRef(false);
  const [saving, setSaving] = useState(false);
  const currentText = useRef({ content, title });
  useEffect(() => {
    currentText.current = { content, title };
  }, [content, title]);
  useEffect(() => {
    if (!isSaved) {
      try {
        localStorage.setItem(
          recoveryKey,
          JSON.stringify({
            content,
            title,
            projectId: selectedProjectId,
            chapterId: editingItemId,
            chapterRevision: editingRevision,
            status: chapterStatus,
            type: chapterStatus === "DRAFT" ? "draft" : "chapter",
          }),
        );
      } catch {
        queueMicrotask(() =>
          setApiError(
            "Não foi possível preservar a recuperação local. Salve ou exporte seu texto antes de sair.",
          ),
        );
      }
    }
    const warn = (event: BeforeUnloadEvent) => {
      if (!isSaved) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [
    content,
    title,
    selectedProjectId,
    editingItemId,
    editingRevision,
    chapterStatus,
    isSaved,
    recoveryKey,
  ]);
  const recoveryChecked = useRef(false);
  useEffect(() => {
    if (recoveryChecked.current || loadingProjects) return;
    recoveryChecked.current = true;
    if (
      recovered.content &&
      remoteRecovery.content &&
      (recovered.content !== remoteRecovery.content ||
        recovered.title !== remoteRecovery.title ||
        (recovered.status &&
          remoteRecovery.status &&
          recovered.status !== remoteRecovery.status) ||
        (editingItemId || null) !== (remoteRecovery.chapterId || null) ||
        recovered.projectId !== remoteRecovery.projectId)
    )
      workspaceConflict.mark();
  }, [
    recovered,
    remoteRecovery,
    workspaceConflict,
    loadingProjects,
    editingItemId,
  ]);
  useEffect(() => {
    if (
      isSaved ||
      loadingProjects ||
      !selectedProjectId ||
      chapterConflict ||
      workspaceConflict.active ||
      resolvingRecovery
    )
      return;
    const timer = setTimeout(
      () =>
        setRemoteRecovery({
          content,
          title,
          projectId: selectedProjectId,
          chapterId: editingItemId || undefined,
          chapterRevision: editingRevision,
          status: chapterStatus,
          type: chapterStatus === "DRAFT" ? "draft" : "chapter",
        }),
      250,
    );
    return () => clearTimeout(timer);
  }, [
    content,
    title,
    selectedProjectId,
    editingItemId,
    editingRevision,
    chapterStatus,
    isSaved,
    loadingProjects,
    chapterConflict,
    workspaceConflict.active,
    resolvingRecovery,
    setRemoteRecovery,
  ]);
  const [isFocus, setIsFocus] = useState(false);
  const writingRef = useRef<HTMLDivElement>(null);
  const enterFocusRef = useRef<HTMLButtonElement>(null);
  const exitFocusRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const writing = writingRef.current;
    if (!isFocus || !writing) return;

    const main = writing.parentElement;
    const trigger = enterFocusRef.current;
    const background = [
      ...Array.from(main?.children ?? []).filter(
        (element) => element !== writing,
      ),
      ...Array.from(main?.parentElement?.children ?? []).filter(
        (element) => element !== main,
      ),
    ].filter(
      (element): element is HTMLElement =>
        element instanceof HTMLElement && !element.inert,
    );
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    background.forEach((element) => {
      element.inert = true;
    });
    exitFocusRef.current?.focus();

    const leaveOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (event.target instanceof Element && event.target.closest("dialog"))
        return;
      setIsFocus(false);
    };
    writing.addEventListener("keydown", leaveOnEscape);
    return () => {
      writing.removeEventListener("keydown", leaveOnEscape);
      background.forEach((element) => {
        element.inert = false;
      });
      document.body.style.overflow = previousOverflow;
      trigger?.focus({ preventScroll: true });
    };
  }, [isFocus]);
  const [copied, setCopied] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportError, setExportError] = useState("");
  const [comparison, setComparison] = useState<{
    label: string;
    title?: string;
    text: string;
  } | null>(null);
  const [loadingComparison, setLoadingComparison] = useState(false);
  const [comparisonError, setComparisonError] = useState("");
  const [success, setSuccess] = useState(false);

  const [font, setFont] = useState<"serif" | "sans" | "mono" | "georgia">(
    "serif",
  );
  const [fontSize, setFontSize] = useState(17);
  const [lineHeight, setLineHeight] = useState<"relaxed" | "loose" | "normal">(
    "relaxed",
  );
  const [indent, setIndent] = useState(true);
  const [showSettings, setShowSettings] = useState(false);

  const editorRef = useRef<HTMLDivElement>(null);
  const savedEditorRange = useRef<Range | null>(null);
  useEffect(() => {
    const remember = () => {
      const editor = editorRef.current,
        selection = window.getSelection();
      if (
        editor &&
        selection?.rangeCount &&
        editor.contains(selection.anchorNode)
      )
        savedEditorRange.current = selection.getRangeAt(0).cloneRange();
    };
    document.addEventListener("selectionchange", remember);
    return () => document.removeEventListener("selectionchange", remember);
  }, []);
  const items =
    exportType === "chapter" ? project?.chapters || [] : project?.drafts || [];

  useEffect(() => {
    try {
      document.execCommand("defaultParagraphSeparator", false, "p");
    } catch {}
  }, []);

  const toPlainText = (html: string) => {
    const spaced = html.replace(
      /<\/(p|div|h[1-6]|li|blockquote)>|<br\s*\/?>/gi,
      "$&\n",
    );
    if (typeof document !== "undefined") {
      const tmp = document.createElement("DIV");
      tmp.innerHTML = spaced;
      return (tmp.textContent || "").trim();
    }
    return spaced.replace(/<[^>]*>/g, "").trim();
  };
  const plainText = toPlainText(content);

  const wordCount = plainText.trim() ? plainText.trim().split(/\s+/).length : 0;
  const readingTime = Math.ceil(wordCount / 200);

  const copyOrShare = async (share: boolean) => {
    setExportError("");
    const text = `${title}\n\n${plainText}`;
    try {
      if (share && navigator.share) {
        await navigator.share({ title, text });
      } else {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setExportError(
        share
          ? "Não foi possível compartilhar o texto."
          : "Não foi possível copiar o texto.",
      );
    }
  };

  const compareVersions = async () => {
    if (loadingComparison) return;
    setLoadingComparison(true);
    setComparisonError("");
    try {
      const remote = workspaceConflict.active
        ? ((await workspaceConflict.read()) as Recovery)
        : await apiRequest<Chapter>(
            `/stories/${selectedProjectId}/chapters/${editingItemId}`,
          );
      setComparison({
        label: workspaceConflict.active
          ? "Recuperação da outra sessão"
          : "Capítulo salvo",
        title: remote.title,
        text: toPlainText(sanitizeHtml(remote.content || "")),
      });
    } catch {
      setComparisonError("Não foi possível carregar a outra versão.");
    } finally {
      setLoadingComparison(false);
    }
  };
  const compareButton = (
    <button
      type="button"
      disabled={loadingComparison}
      className="rounded-xl border border-current px-3 py-2 disabled:opacity-50"
      onClick={() => void compareVersions()}
    >
      {loadingComparison ? "Carregando versões…" : "Comparar versões"}
    </button>
  );

  const applyFormat = (command: string, value?: string) => {
    const editor = editorRef.current;
    if (!editor || saving || resolvingRecovery) return;
    editor.focus();
    const selection = window.getSelection(),
      range = savedEditorRange.current;
    if (selection && range && editor.contains(range.commonAncestorContainer)) {
      selection.removeAllRanges();
      selection.addRange(range);
    }
    prepareEditorBlocks(editor);
    document.execCommand(command, false, value);
    prepareEditorBlocks(editor);
    if (selection?.rangeCount && editor.contains(selection.anchorNode))
      savedEditorRange.current = selection.getRangeAt(0).cloneRange();
    setContent(editor.innerHTML);
    setIsSaved(false);
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    e.preventDefault();
    const text = e.clipboardData.getData("text/plain");
    document.execCommand("insertHTML", false, textToHtml(text));
    if (editorRef.current) setContent(editorRef.current.innerHTML);
    setIsSaved(false);
  };

  const handleSave = async (asNewDraft = false) => {
    if (inFlight.current || resolvingRecovery || workspaceConflict.active)
      return;
    if (!selectedProjectId) {
      setApiError("Crie ou selecione um livro antes de salvar o texto.");
      return;
    }
    setApiError("");
    inFlight.current = true;
    setSaving(true);
    const sent = { content, title };
    try {
      setRemoteRecovery({
        content,
        title,
        projectId: selectedProjectId,
        chapterId: editingItemId || undefined,
        chapterRevision: editingRevision,
        status: chapterStatus,
        type: chapterStatus === "DRAFT" ? "draft" : "chapter",
      });
      if (!(await flushWorkspace())) {
        setApiError(
          "Resolva a recuperação pendente antes de salvar o capítulo.",
        );
        return;
      }
      const savedChapter = await saveChapter(
        selectedProjectId,
        {
          title: title.trim() || "Sem Título",
          content: sanitizeHtml(content),
          revision: asNewDraft ? undefined : editingRevision,
          status: asNewDraft ? "DRAFT" : chapterStatus,
        },
        asNewDraft ? undefined : editingItemId || undefined,
      );
      const key = savedChapter.status === "DRAFT" ? "drafts" : "chapters";
      setProjects((previous) =>
        previous.map((project) =>
          project.id === selectedProjectId
            ? {
                ...project,
                chapters:
                  key === "chapters"
                    ? [
                        ...project.chapters.filter(
                          (item) => item.id !== savedChapter.id,
                        ),
                        savedChapter,
                      ]
                    : project.chapters.filter(
                        (item) => item.id !== savedChapter.id,
                      ),
                drafts:
                  key === "drafts"
                    ? [
                        ...project.drafts.filter(
                          (item) => item.id !== savedChapter.id,
                        ),
                        savedChapter,
                      ]
                    : project.drafts.filter(
                        (item) => item.id !== savedChapter.id,
                      ),
              }
            : project,
        ),
      );
      setEditingItemId(savedChapter.id);
      setEditingRevision(savedChapter.revision);
      setChapterConflict(false);
      setExportType(key === "drafts" ? "draft" : "chapter");
      setSelectedStatus(savedChapter.status);
      const unchanged =
        currentText.current.content === sent.content &&
        currentText.current.title === sent.title;
      setIsSaved(unchanged);
      if (unchanged) {
        localStorage.removeItem(recoveryKey);
        setRemoteRecovery({});
      }
      window.dispatchEvent(new Event("capitulando:data-changed"));
      setSuccess(true);
      setTimeout(() => setSuccess(false), 3000);
    } catch (error) {
      setChapterConflict(error instanceof ApiError && error.status === 409);
      if (
        error instanceof ApiError &&
        error.status === 404 &&
        editingItemId &&
        !asNewDraft
      ) {
        setEditingItemId(null);
        setEditingRevision(undefined);
        setExportType("draft");
        setSelectedStatus("DRAFT");
        setApiError(
          "O capítulo não está mais disponível. Seu texto foi preservado e pode ser salvo como rascunho.",
        );
        return;
      }
      setApiError(
        error instanceof Error
          ? error.message
          : "Não foi possível salvar o texto.",
      );
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  };

  const reloadChapter = async () => {
    if (
      !editingItemId ||
      inFlight.current ||
      !confirm(
        "Carregar a versão atual e descartar esta edição local? Para preservar seu texto, salve sua cópia como novo rascunho.",
      )
    )
      return;
    inFlight.current = true;
    setSaving(true);
    const localBeforeReload = { ...currentText.current };
    try {
      const chapter = await apiRequest<Chapter>(
        `/stories/${selectedProjectId}/chapters/${editingItemId}`,
      );
      if (
        currentText.current.content !== localBeforeReload.content ||
        currentText.current.title !== localBeforeReload.title
      )
        throw new Error(
          "Seu texto mudou durante o carregamento. A edição local foi preservada; tente novamente.",
        );
      const html = sanitizeHtml(chapter.content || "");
      setContent(html);
      setTitle(chapter.title);
      setEditingRevision(chapter.revision);
      setExportType(chapter.status === "DRAFT" ? "draft" : "chapter");
      setSelectedStatus(chapter.status);
      setProjects((previous) =>
        previous.map((project) =>
          project.id !== selectedProjectId
            ? project
            : {
                ...project,
                chapters: [
                  ...project.chapters.filter((item) => item.id !== chapter.id),
                  ...(chapter.status === "DRAFT" ? [] : [chapter]),
                ],
                drafts: [
                  ...project.drafts.filter((item) => item.id !== chapter.id),
                  ...(chapter.status === "DRAFT" ? [chapter] : []),
                ],
              },
        ),
      );
      if (editorRef.current) {
        editorRef.current.innerHTML = html;
        prepareEditorBlocks(editorRef.current);
      }
      setIsSaved(true);
      setChapterConflict(false);
      setApiError("");
      localStorage.removeItem(recoveryKey);
      setRemoteRecovery({});
    } catch (error) {
      setApiError(
        error instanceof Error
          ? error.message
          : "Não foi possível carregar o capítulo.",
      );
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  };

  const resolveRecovery = async (choice: "local" | "remote" | "merge") => {
    if (resolvingRecovery) return;
    setResolvingRecovery(true);
    setApiError("");
    try {
      const remote = (await workspaceConflict.read()) as Recovery;
      const local: Recovery = {
        content,
        title,
        projectId: selectedProjectId,
        chapterId: editingItemId || undefined,
        chapterRevision: editingRevision,
        status: chapterStatus,
        type: chapterStatus === "DRAFT" ? "draft" : "chapter",
      };
      if (
        choice === "merge" &&
        (remote.projectId !== selectedProjectId ||
          remote.chapterId !== local.chapterId)
      )
        throw new Error(
          "As recuperações pertencem a capítulos diferentes. Escolha uma versão ou preserve o texto em um novo rascunho.",
        );
      const selected: Recovery =
        choice === "remote"
          ? { ...remote }
          : choice === "merge"
            ? {
                ...local,
                content: [
                  sanitizeHtml(content),
                  "<hr><p>Outra sessão</p>",
                  sanitizeHtml(remote.content || ""),
                ].join(""),
              }
            : local;
      if (selected.chapterId && selected.projectId) {
        const chapter = await apiRequest<Chapter>(
          "/stories/" + selected.projectId + "/chapters/" + selected.chapterId,
        );
        selected.chapterRevision = chapter.revision;
        selected.status ??= chapter.status;
        setProjects((previous) =>
          previous.map((project) =>
            project.id !== selected.projectId
              ? project
              : {
                  ...project,
                  chapters: [
                    ...project.chapters.filter((c) => c.id !== chapter.id),
                    ...(chapter.status !== "DRAFT" ? [chapter] : []),
                  ],
                  drafts: [
                    ...project.drafts.filter((c) => c.id !== chapter.id),
                    ...(chapter.status === "DRAFT" ? [chapter] : []),
                  ],
                },
          ),
        );
      }
      await workspaceConflict.resolve("local", selected);
      const html = sanitizeHtml(selected.content || "");
      setContent(html);
      setTitle(selected.title || "Novo Capítulo");
      setSelectedProjectId(selected.projectId || selectedProjectId);
      setEditingItemId(selected.chapterId || null);
      setEditingRevision(selected.chapterRevision);
      setExportType(
        selected.status
          ? selected.status === "DRAFT"
            ? "draft"
            : "chapter"
          : selected.type || "chapter",
      );
      setSelectedStatus(selected.status);
      currentText.current = {
        content: html,
        title: selected.title || "Novo Capítulo",
      };
      if (editorRef.current) {
        editorRef.current.innerHTML = html;
        prepareEditorBlocks(editorRef.current);
      }
      setChapterConflict(false);
      setIsSaved(false);
    } catch (e) {
      setApiError(
        e instanceof Error ? e.message : "Falha ao resolver a recuperação.",
      );
    } finally {
      setResolvingRecovery(false);
    }
  };
  function openStoredChapter(chapter: Chapter) {
    const html = sanitizeHtml(chapter.content || "");
    setSelectedProjectId(chapter.storyId);
    setEditingItemId(chapter.id);
    setEditingRevision(chapter.revision);
    setSelectedStatus(chapter.status);
    setExportType(chapter.status === "DRAFT" ? "draft" : "chapter");
    setChapterConflict(false);
    setApiError("");
    setTitle(chapter.title);
    setContent(html);
    setIsSaved(true);
    if (editorRef.current) {
      editorRef.current.innerHTML = html;
      prepareEditorBlocks(editorRef.current);
    }
  }

  function downloadText() {
    const blob = new Blob([`${title}\n\n${plainText}`], {
      type: "text/plain;charset=utf-8",
    });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.href = url;
    link.download = `${title.toLowerCase().replace(/\s+/g, "_")}.txt`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function downloadPdf() {
    if (exportingPdf) return;
    setExportingPdf(true);
    setExportError("");
    try {
      const { downloadWritingPdf } = await import("@/lib/writing-pdf");
      await downloadWritingPdf({
        title,
        html: content,
        bookTitle: project?.title,
        indent,
      });
    } catch {
      setExportError("Não foi possível baixar o PDF. Tente novamente.");
    } finally {
      setExportingPdf(false);
    }
  }

  const fontClass = {
    serif: "font-serif",
    sans: "font-sans",
    mono: "font-mono",
    georgia: "font-[Georgia,serif]",
  }[font];
  const saveLabel = saving
    ? "Salvando…"
    : isSaved
      ? "Salvo"
      : "Alterações pendentes";
  const typographyOption =
    "rounded-xl border border-[#4b1d3f]/20 bg-white px-3 py-2 text-xs font-semibold text-stone-800 hover:bg-[#f3ccde]/40 aria-pressed:border-[#4b1d3f] aria-pressed:bg-[#4b1d3f] aria-pressed:text-white dark:border-[#382b47] dark:bg-[#24172d] dark:text-stone-200 dark:hover:bg-[#302039] dark:aria-pressed:border-pink-800 dark:aria-pressed:bg-pink-800 dark:aria-pressed:text-white";

  return (
    <div
      ref={writingRef}
      role={isFocus ? "dialog" : undefined}
      aria-modal={isFocus || undefined}
      aria-label={isFocus ? "Modo Foco" : undefined}
      className={`font-sans ${isFocus ? "fixed inset-0 z-50 !mt-0 overflow-y-auto overscroll-contain bg-[#fcf8f2] px-4 py-5 dark:bg-[#120e17] sm:px-8 sm:py-8" : ""}`}
    >
      <div
        className={
          isFocus
            ? "mx-auto max-w-4xl space-y-5"
            : "mx-auto max-w-5xl space-y-5"
        }
      >
        <style>{`
        .editor-area p, .editor-area div { text-indent: ${indent ? "2.5em" : "0"} !important; margin-bottom: 0.85em; display: block; }
        .editor-area h1 { font-size: 2em; font-weight: 700; line-height: 1.2; margin: 0.67em 0; }
        .editor-area h2 { font-size: 1.5em; font-weight: 700; line-height: 1.3; margin: 0.83em 0; }
        .editor-area ul { list-style-type: disc; padding-inline-start: 2em; margin: 0.75em 0; }
        .editor-area ol { list-style-type: decimal; padding-inline-start: 2em; margin: 0.75em 0; }
        .editor-area li { display: list-item; }
        .editor-area li > p, .editor-area li > div { text-indent: 0 !important; margin: 0; }
        .editor-area h1, .editor-area h2, .editor-area blockquote, .editor-area ul, .editor-area ol, .editor-area li { text-indent: 0 !important; }
      `}</style>

        {apiError && (
          <div
            role="alert"
            className="rounded-xl bg-red-100 p-3 text-sm text-red-800 dark:bg-red-950 dark:text-red-100"
          >
            {apiError}
            {chapterConflict && !workspaceConflict.active && (
              <div className="mt-3 flex flex-wrap gap-3">
                {compareButton}
                <button
                  disabled={saving}
                  className="rounded-xl border border-current px-3 py-2 font-bold disabled:opacity-50"
                  onClick={() => void handleSave(true)}
                >
                  Salvar minha cópia como novo rascunho
                </button>
                <button
                  disabled={saving}
                  className="rounded-xl border border-current px-3 py-2 disabled:opacity-50"
                  onClick={() => void reloadChapter()}
                >
                  Carregar versão atual do capítulo
                </button>
              </div>
            )}
          </div>
        )}
        {workspaceConflict.active && (
          <div
            role="alert"
            className="rounded-xl border border-amber-400 bg-amber-50 p-4 text-stone-900 dark:bg-amber-950 dark:text-stone-100"
          >
            <h3 className="font-bold">Recuperação alterada em outra sessão</h3>
            <p>
              Esta recuperação é o texto ainda não salvo no capítulo. Escolha
              qual será sua próxima edição sobre a versão atual do capítulo
              salvo. As opções abaixo resolvem a recuperação e atualizam a
              revisão do capítulo em uma única etapa.
            </p>
            <div className="mt-3 flex flex-wrap gap-3">
              {compareButton}
              {(
                [
                  ["local", "Manter meu texto"],
                  ["remote", "Usar recuperação da outra sessão"],
                  ["merge", "Mesclar recuperações"],
                ] as const
              ).map(([choice, label]) => (
                <button
                  key={choice}
                  disabled={resolvingRecovery}
                  className="rounded-xl border border-current px-3 py-2 disabled:opacity-50"
                  onClick={() => void resolveRecovery(choice)}
                >
                  {label}
                </button>
              ))}
            </div>
            {resolvingRecovery && <p role="status">Resolvendo recuperação…</p>}
          </div>
        )}
        {comparisonError && (chapterConflict || workspaceConflict.active) && (
          <p role="alert" className="text-sm text-red-700 dark:text-red-300">
            {comparisonError}
          </p>
        )}
        {comparison && (
          <WorldDialog
            title="Comparar versões"
            onClose={() => setComparison(null)}
          >
            <div className="grid gap-3 sm:grid-cols-2">
              {[
                { label: "Sessão atual", title, text: plainText },
                comparison,
              ].map((version) => (
                <section
                  key={version.label}
                  className="min-w-0 rounded-2xl border border-[#4b1d3f]/20 p-3 dark:border-[#382b47]"
                >
                  <h4 className="text-sm font-bold">{version.label}</h4>
                  {version.title && (
                    <p className="mt-2 break-words font-serif font-bold">
                      {version.title}
                    </p>
                  )}
                  <p className="mt-1 max-h-52 overflow-y-auto whitespace-pre-wrap break-words text-sm">
                    {version.text || "Sem texto"}
                  </p>
                </section>
              ))}
            </div>
          </WorldDialog>
        )}
        {chapterToOpen && (
          <div className="rounded-xl border border-amber-400 bg-amber-50 p-4 text-sm text-stone-900 dark:bg-amber-950 dark:text-stone-100">
            <p>
              Há uma recuperação de outro texto. Salve a recuperação antes de
              abrir “{chapterToOpen.title}”.
            </p>
            <button
              type="button"
              disabled={saving || loadingProjects || workspaceConflict.active}
              className="mt-2 rounded-lg border border-current px-3 py-2 font-semibold disabled:opacity-50"
              onClick={() => {
                if (
                  !isSaved &&
                  !confirm(
                    "Descartar a recuperação e abrir o capítulo selecionado?",
                  )
                )
                  return;
                if (!isSaved) {
                  localStorage.removeItem(recoveryKey);
                  setRemoteRecovery({});
                }
                openStoredChapter(chapterToOpen);
                setChapterToOpen(undefined);
              }}
            >
              Abrir capítulo selecionado
            </button>
          </div>
        )}
        {isFocus ? (
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#4b1d3f]/15 pb-4 dark:border-[#382b47]">
            <div>
              <h2 className="font-serif text-xl font-bold">Modo Foco</h2>
              <p
                role="status"
                className="mt-0.5 text-xs text-stone-600 dark:text-stone-400"
              >
                {saveLabel}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                disabled={saving || loadingProjects || !selectedProjectId}
                onClick={() => void handleSave()}
                className="rounded-xl bg-[#4b1d3f] px-3 py-2 text-xs font-bold text-white disabled:opacity-50 dark:bg-pink-800"
              >
                {editingItemId ? "Atualizar" : "Salvar"}
              </button>
              <button
                ref={exitFocusRef}
                onClick={() => setIsFocus(false)}
                className="flex items-center gap-1.5 rounded-xl border border-[#4b1d3f]/30 px-3 py-2 text-xs font-bold dark:border-[#382b47]"
              >
                <Minimize2 size={15} /> Sair do Foco
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4 rounded-3xl border border-[#4b1d3f]/20 bg-[#FCF8F2] p-4 dark:border-[#2e1d3a] dark:bg-[#1a1120] sm:p-5">
            <div className="flex items-center gap-3">
              <div className="shrink-0 rounded-2xl border border-[#4b1d3f]/20 bg-[#f3ccde]/40 p-3 text-[#4b1d3f] dark:border-[#3d224d] dark:bg-[#281832] dark:text-pink-300">
                <Feather size={24} />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                  <h2 className="text-xl font-bold font-serif text-stone-900 dark:text-stone-100">
                    Espaço de Escrita
                  </h2>
                  <span
                    role="status"
                    className={`shrink-0 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-semibold ${isSaved ? "border-emerald-300 bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200" : "border-amber-200 bg-amber-100 text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200"}`}
                  >
                    {saveLabel}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 border-t border-[#4b1d3f]/10 pt-4 dark:border-[#2e1d3a]">
              <div className="flex min-w-0 max-w-full items-center gap-1.5 rounded-xl border border-[#4b1d3f]/20 bg-white px-3 py-2 dark:border-[#382245] dark:bg-[#24172d]">
                <BookOpen
                  size={15}
                  className="shrink-0 text-[#4b1d3f] dark:text-pink-300"
                />
                <select
                  aria-label="Livro"
                  value={selectedProjectId}
                  disabled={saving}
                  onChange={(e) => {
                    if (e.target.value === "new") {
                      setIsNewModalOpen(true);
                      return;
                    }
                    if (
                      !isSaved &&
                      !confirm(
                        "Salvar ou exportar o texto antes de trocar de livro. Deseja descartar esta edição?",
                      )
                    )
                      return;
                    setSelectedProjectId(e.target.value);
                    setEditingItemId(null);
                    setEditingRevision(undefined);
                    setSelectedStatus(undefined);
                    setChapterConflict(false);
                    setContent("");
                    setTitle("Novo Capítulo");
                    setIsSaved(true);
                    localStorage.removeItem(recoveryKey);
                    setRemoteRecovery({});
                    if (editorRef.current) editorRef.current.innerHTML = "";
                  }}
                  className="min-w-0 max-w-48 cursor-pointer truncate bg-transparent text-xs font-bold text-stone-800 dark:text-stone-200"
                >
                  {loadingProjects && (
                    <option value="">Carregando projetos…</option>
                  )}
                  {!loadingProjects && projects.length === 0 && (
                    <option value="">Nenhum livro criado</option>
                  )}
                  {projects.map((p) => (
                    <option
                      key={p.id}
                      value={p.id}
                      className="dark:bg-[#24172d]"
                    >
                      {p.title}
                    </option>
                  ))}
                  <option
                    value="new"
                    className="font-bold text-[#4b1d3f] dark:text-pink-300"
                  >
                    + Criar Livro...
                  </option>
                </select>
              </div>

              <div className="flex items-center gap-1 bg-white dark:bg-[#24172d] p-1 rounded-xl border border-[#4b1d3f]/20 dark:border-[#382245] text-xs">
                <button
                  type="button"
                  aria-pressed={exportType === "chapter"}
                  disabled={saving || resolvingRecovery}
                  onClick={() => {
                    setExportType("chapter");
                    if (chapterStatus === "DRAFT") {
                      setSelectedStatus("IN_REVIEW");
                      if (content || editingItemId) setIsSaved(false);
                    }
                  }}
                  className={`px-2.5 py-1 rounded-lg font-semibold ${exportType === "chapter" ? "bg-[#4b1d3f] text-white dark:bg-pink-800" : "text-stone-600 dark:text-stone-400"}`}
                >
                  Capítulo
                </button>
                <button
                  type="button"
                  aria-pressed={exportType === "draft"}
                  disabled={saving || resolvingRecovery}
                  onClick={() => {
                    setExportType("draft");
                    if (chapterStatus !== "DRAFT") {
                      setSelectedStatus("DRAFT");
                      if (content || editingItemId) setIsSaved(false);
                    }
                  }}
                  className={`px-2.5 py-1 rounded-lg font-semibold ${exportType === "draft" ? "bg-[#4b1d3f] text-white dark:bg-pink-800" : "text-stone-600 dark:text-stone-400"}`}
                >
                  Rascunho
                </button>
              </div>

              <div className="flex min-w-0 max-w-full items-center gap-1.5 rounded-xl border border-[#4b1d3f]/20 bg-white px-3 py-2 dark:border-[#382245] dark:bg-[#24172d]">
                <FolderOpen
                  size={15}
                  className="shrink-0 text-[#4b1d3f] dark:text-pink-300"
                />
                <select
                  aria-label="Capítulo ou rascunho"
                  value={editingItemId || ""}
                  disabled={saving}
                  onChange={(e) => {
                    if (
                      !isSaved &&
                      !confirm(
                        "Descartar o texto ainda não salvo? Exporte ou salve antes de continuar.",
                      )
                    )
                      return;
                    const item = items.find((i) => i.id === e.target.value);
                    if (item) {
                      openStoredChapter(item);
                    } else {
                      setEditingItemId(null);
                      setEditingRevision(undefined);
                      setSelectedStatus(undefined);
                      setChapterConflict(false);
                    }
                  }}
                  className="min-w-0 max-w-48 truncate bg-transparent text-xs font-bold text-stone-800 dark:text-stone-200"
                >
                  <option value="">-- Carregar --</option>
                  {items.map((i) => (
                    <option
                      key={i.id}
                      value={i.id}
                      className="dark:bg-[#24172d]"
                    >
                      {i.title}
                    </option>
                  ))}
                </select>
              </div>

              <label className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                Status do capítulo
                <select
                  value={chapterStatus}
                  disabled={saving || resolvingRecovery}
                  onChange={(event) => {
                    setSelectedStatus(event.target.value as Chapter["status"]);
                    setIsSaved(false);
                  }}
                  className="rounded-xl border border-[#4b1d3f]/20 bg-white px-2 py-1.5 text-stone-900 dark:border-[#382245] dark:bg-[#24172d] dark:text-stone-100"
                >
                  {Object.entries(chapterStatusLabels).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>

              <button
                onClick={() => {
                  if (
                    !isSaved &&
                    !confirm("Descartar o texto ainda não salvo?")
                  )
                    return;
                  setEditingItemId(null);
                  setEditingRevision(undefined);
                  setSelectedStatus(undefined);
                  setChapterConflict(false);
                  localStorage.removeItem(recoveryKey);
                  setRemoteRecovery({});
                  setIsSaved(true);
                  setTitle("Novo Capítulo");
                  setContent("");
                  if (editorRef.current) editorRef.current.innerHTML = "";
                }}
                className="p-2.5 bg-white dark:bg-[#24172d] text-stone-700 dark:text-stone-200 rounded-xl border border-[#4b1d3f]/20 dark:border-[#382245] text-xs"
                title="Novo"
              >
                <PlusCircle size={15} />
              </button>
              <button
                disabled={saving || loadingProjects || !selectedProjectId}
                onClick={() => void handleSave()}
                className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5 ${success ? "bg-emerald-600 text-white" : "bg-[#4b1d3f] dark:bg-pink-800 text-white"}`}
              >
                {success ? (
                  <Check size={16} />
                ) : editingItemId ? (
                  <RefreshCw size={15} />
                ) : (
                  <Send size={15} />
                )}
                <span>
                  {success
                    ? "Atualizado!"
                    : editingItemId
                      ? "Atualizar"
                      : "Salvar"}
                </span>
              </button>
            </div>
          </div>
        )}

        {/* FERRAMENTAS & AÇÕES */}
        <div
          className={
            isFocus
              ? "hidden"
              : "flex flex-wrap items-center justify-between gap-2 px-1"
          }
        >
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              aria-expanded={showSettings}
              onClick={() => setShowSettings(!showSettings)}
              className="p-2 bg-[#FCF8F2] dark:bg-[#1a1120] text-stone-700 dark:text-stone-300 rounded-xl border border-[#4b1d3f]/20 dark:border-[#2e1d3a] text-xs font-semibold flex items-center gap-1.5"
            >
              <Sliders size={15} /> Tipografia
            </button>
            <button
              onClick={() => void copyOrShare(false)}
              className="p-2 bg-[#FCF8F2] dark:bg-[#1a1120] text-stone-700 dark:text-stone-300 rounded-xl border border-[#4b1d3f]/20 dark:border-[#2e1d3a] text-xs font-semibold flex items-center gap-1.5"
            >
              {copied ? (
                <Check size={15} className="text-emerald-600" />
              ) : (
                <Copy size={15} />
              )}{" "}
              {copied ? "Copiado!" : "Copiar"}
            </button>
            <button
              onClick={() => void copyOrShare(true)}
              className="p-2 bg-[#FCF8F2] dark:bg-[#1a1120] text-stone-700 dark:text-stone-300 rounded-xl border border-[#4b1d3f]/20 dark:border-[#2e1d3a] text-xs font-semibold flex items-center gap-1.5"
            >
              <Share2 size={15} /> Compartilhar
            </button>
            <button
              onClick={downloadText}
              className="p-2 bg-[#FCF8F2] dark:bg-[#1a1120] text-stone-700 dark:text-stone-300 rounded-xl border border-[#4b1d3f]/20 dark:border-[#2e1d3a] text-xs font-semibold flex items-center gap-1.5"
            >
              <Download size={15} /> .TXT
            </button>
            <button
              onClick={() => void downloadPdf()}
              disabled={exportingPdf}
              className="p-2 bg-[#FCF8F2] dark:bg-[#1a1120] text-stone-700 dark:text-stone-300 rounded-xl border border-[#4b1d3f]/20 dark:border-[#2e1d3a] text-xs font-semibold flex items-center gap-1.5"
            >
              <FileDown size={15} />{" "}
              {exportingPdf ? "Gerando PDF…" : "Baixar PDF"}
            </button>
          </div>
          <button
            ref={enterFocusRef}
            onClick={() => setIsFocus(true)}
            className="p-2 bg-[#f3ccde]/40 dark:bg-[#281832] text-[#4b1d3f] dark:text-pink-300 border border-[#4b1d3f]/30 dark:border-[#3d224d] rounded-xl text-xs font-bold flex items-center gap-1.5"
          >
            <Maximize2 size={15} /> Modo Foco
          </button>
        </div>

        {exportError && (
          <p role="alert" className="text-sm text-red-700 dark:text-red-300">
            {exportError}
          </p>
        )}

        {/* PAINEL DE CONFIGURAÇÕES */}
        {showSettings && (
          <div className="grid gap-x-6 gap-y-4 rounded-3xl border border-[#4b1d3f]/20 bg-[#FCF8F2] p-4 font-sans text-xs shadow-sm sm:grid-cols-2 xl:grid-cols-[1.2fr_0.7fr_1fr] dark:border-[#2e1d3a] dark:bg-[#1a1120]">
            <fieldset className="min-w-0">
              <legend className="mb-2 font-bold text-stone-700 dark:text-stone-300">
                Fonte
              </legend>
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    ["serif", "Serifada"],
                    ["sans", "Sem serifa"],
                    ["mono", "Monoespaçada"],
                    ["georgia", "Georgia"],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={font === value}
                    onClick={() => setFont(value)}
                    className={typographyOption}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </fieldset>
            <div>
              <label
                htmlFor="writingsection-field-1"
                className="block font-bold text-stone-700 dark:text-stone-300 mb-1"
              >
                Tamanho: {fontSize}px
              </label>
              <input
                id="writingsection-field-1"
                type="range"
                min="14"
                max="32"
                value={fontSize}
                onChange={(e) => setFontSize(Number(e.target.value))}
                className="mt-2 w-full cursor-pointer accent-[#4b1d3f] dark:accent-pink-600"
              />
            </div>
            <fieldset className="min-w-0">
              <legend className="mb-2 font-bold text-stone-700 dark:text-stone-300">
                Espaçamento
              </legend>
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    ["normal", "Normal"],
                    ["relaxed", "Confortável"],
                    ["loose", "Amplo"],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={lineHeight === value}
                    onClick={() => setLineHeight(value)}
                    className={typographyOption}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </fieldset>
          </div>
        )}

        {/* EDITOR */}
        <div
          className={`mx-auto flex w-full max-w-4xl flex-col gap-5 rounded-3xl border border-[#4b1d3f]/20 bg-[#FCF8F2] shadow-xs dark:border-[#2e1d3a] dark:bg-[#1a1120] ${isFocus ? "p-4 sm:p-8 md:p-10" : "p-4 sm:p-8 md:px-12"}`}
        >
          <div className="flex flex-wrap items-center gap-1.5 pb-3 border-b border-[#4b1d3f]/15 dark:border-[#2e1d3a] text-stone-700 dark:text-stone-300">
            <button
              onMouseDown={(event) => event.preventDefault()}
              aria-label="Negrito"
              onClick={() => applyFormat("bold")}
              className="p-1.5 hover:bg-[#f3ccde]/40 dark:hover:bg-[#281832] rounded-lg font-bold"
            >
              <Bold size={16} />
            </button>
            <button
              onMouseDown={(event) => event.preventDefault()}
              aria-label="Itálico"
              onClick={() => applyFormat("italic")}
              className="p-1.5 hover:bg-[#f3ccde]/40 dark:hover:bg-[#281832] rounded-lg italic"
            >
              <Italic size={16} />
            </button>
            <button
              onMouseDown={(event) => event.preventDefault()}
              aria-label="Sublinhado"
              onClick={() => applyFormat("underline")}
              className="p-1.5 hover:bg-[#f3ccde]/40 dark:hover:bg-[#281832] rounded-lg underline"
            >
              <Underline size={16} />
            </button>
            <div className="h-4 w-px bg-stone-300 dark:bg-stone-700 mx-1" />
            <button
              onMouseDown={(event) => event.preventDefault()}
              aria-label="Título H1"
              onClick={() => applyFormat("formatBlock", "<h1>")}
              className="p-1.5 hover:bg-[#f3ccde]/40 dark:hover:bg-[#281832] rounded-lg"
            >
              <Heading1 size={16} />
            </button>
            <button
              onMouseDown={(event) => event.preventDefault()}
              aria-label="Título H2"
              onClick={() => applyFormat("formatBlock", "<h2>")}
              className="p-1.5 hover:bg-[#f3ccde]/40 dark:hover:bg-[#281832] rounded-lg"
            >
              <Heading2 size={16} />
            </button>
            <div className="h-4 w-px bg-stone-300 dark:bg-[#2e1d3a] mx-1" />
            <button
              onMouseDown={(event) => event.preventDefault()}
              aria-label="Citação"
              onClick={() => applyFormat("formatBlock", "<blockquote>")}
              className="p-1.5 hover:bg-[#f3ccde]/40 dark:hover:bg-[#281832] rounded-lg"
            >
              <Quote size={16} />
            </button>
            <button
              onMouseDown={(event) => event.preventDefault()}
              aria-label="Lista"
              onClick={() => applyFormat("insertUnorderedList")}
              className="p-1.5 hover:bg-[#f3ccde]/40 dark:hover:bg-[#281832] rounded-lg"
            >
              <List size={16} />
            </button>
            <div className="h-4 w-px bg-stone-300 dark:bg-[#2e1d3a] mx-1" />
            <button
              onClick={() => setIndent(!indent)}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1 ${indent ? "bg-[#4b1d3f] text-white dark:bg-pink-800" : "hover:bg-[#f3ccde]/40 dark:hover:bg-[#281832]"}`}
            >
              <Indent size={14} /> {indent ? "Recuo Ativo" : "Sem Recuo"}
            </button>
          </div>

          <div>
            <input
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setIsSaved(false);
              }}
              placeholder="Título..."
              className="w-full border-b border-transparent bg-transparent pb-1 font-serif text-xl font-bold leading-snug text-stone-900 hover:border-stone-300 focus:border-[#4b1d3f] focus:outline-none sm:text-2xl dark:text-stone-100 dark:focus:border-pink-400"
            />
          </div>

          <div>
            <div
              ref={(element) => {
                editorRef.current = element;
                if (element && !element.dataset.initialized) {
                  element.innerHTML = sanitizeHtml(content);
                  prepareEditorBlocks(element);
                  element.dataset.initialized = "true";
                }
              }}
              contentEditable={!saving && !resolvingRecovery}
              onPaste={handlePaste}
              onInput={(e) => {
                prepareEditorBlocks(e.currentTarget);
                setContent(e.currentTarget.innerHTML);
                setIsSaved(false);
              }}
              style={{ fontSize: `${fontSize}px` }}
              className={`editor-area min-h-[clamp(16rem,40vh,28rem)] w-full whitespace-pre-wrap bg-transparent text-stone-800 [overflow-wrap:anywhere] focus:outline-none dark:text-stone-200 ${fontClass} ${lineHeight === "normal" ? "leading-normal" : lineHeight === "loose" ? "leading-loose" : "leading-[1.7]"}`}
            />
          </div>

          <div className="pt-4 border-t border-[#4b1d3f]/15 dark:border-[#2e1d3a] flex flex-wrap items-center justify-between text-xs text-stone-600 dark:text-stone-400 font-medium gap-3">
            <div className="flex flex-wrap items-center gap-4">
              <span className="flex items-center gap-1.5">
                <FileText
                  size={14}
                  className="text-[#4b1d3f] dark:text-pink-300"
                />{" "}
                <strong>{wordCount}</strong> Palavras
              </span>
              <span className="flex items-center gap-1.5">
                <Type size={14} className="text-[#4b1d3f] dark:text-pink-300" />{" "}
                <strong>{plainText.length}</strong> Caracteres
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-stone-600 dark:text-stone-400">
              <Clock size={14} /> <span>~{readingTime} min de leitura</span>
            </div>
          </div>
        </div>

        {isNewModalOpen && (
          <BookDialog
            defaultGenre="Fantasia"
            onClose={() => setIsNewModalOpen(false)}
            onSave={async (details) => {
              const story = await createStory(details);
              setProjects((previous) => [
                ...previous,
                { ...story, chapters: [], drafts: [] },
              ]);
              setSelectedProjectId(story.id);
              setEditingItemId(null);
              setEditingRevision(undefined);
              setSelectedStatus(undefined);
              setChapterConflict(false);
            }}
          />
        )}
      </div>
    </div>
  );
}
