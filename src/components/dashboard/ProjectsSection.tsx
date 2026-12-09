"use client";

import { sanitizeHtml } from "@/lib/html";
import Image from "next/image";
import { BookDialog } from "./BookDialog";
import React, { useEffect, useState } from "react";
import {
  BookOpen,
  FileText,
  FileCode,
  Trash2,
  Eye,
  X,
  Edit3,
  Plus,
} from "lucide-react";
import {
  deleteChapter,
  deleteStory,
  loadWritingProjects,
  createStory,
  storyStatusLabels,
  chapterStatusLabels,
  updateStory,
  type Chapter,
  type WritingProject,
} from "@/lib/writing-api";

export function ProjectsSection({
  initialStoryId,
  onEditChapter,
}: {
  initialStoryId?: string;
  onEditChapter: (chapter: Chapter) => void;
}) {
  const [projects, setProjects] = useState<WritingProject[]>([]);
  const [activeTabMap, setActiveTabMap] = useState<
    Record<string, "chapters" | "drafts">
  >({});
  const [readingItem, setReadingItem] = useState<Chapter | null>(null);
  const [bookDialog, setBookDialog] = useState<{
    story?: WritingProject;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [storyFilter, setStoryFilter] = useState(initialStoryId || "");

  const refresh = async () => setProjects(await loadWritingProjects());
  useEffect(() => {
    loadWritingProjects()
      .then(setProjects)
      .catch((err: unknown) =>
        setError(
          err instanceof Error
            ? err.message
            : "Não foi possível carregar os projetos.",
        ),
      )
      .finally(() => setLoading(false));
  }, []);

  const handleDeleteItem = async (
    projectId: string,
    item: Chapter,
    e: React.MouseEvent,
  ) => {
    e.stopPropagation();
    if (
      !confirm(
        "Excluir este capítulo? Os eventos vinculados serão mantidos na timeline sem o vínculo com o capítulo.",
      )
    )
      return;
    try {
      await deleteChapter(projectId, item.id);
      await refresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível excluir o capítulo.",
      );
    }
  };

  const handleDeleteProject = async (
    projectId: string,
    e: React.MouseEvent,
  ) => {
    e.stopPropagation();
    if (!confirm("Excluir este livro e todos os seus capítulos?")) return;
    try {
      await deleteStory(projectId);
      setProjects((prev) => prev.filter((p) => p.id !== projectId));
      if (storyFilter === projectId) setStoryFilter("");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível excluir o projeto.",
      );
    }
  };
  const visibleProjects = projects.filter(
    (project) => !storyFilter || project.id === storyFilter,
  );

  return (
    <div className="space-y-6 font-sans">
      <div className="bg-[#fcf8f2] dark:bg-[#1a1120] p-5 rounded-3xl border border-[#4b1d3f]/20 dark:border-[#2e1d3a] flex flex-wrap items-center gap-3.5 shadow-xs">
        <div className="p-3 bg-[#f3ccde]/40 dark:bg-[#281832] text-[#4b1d3f] dark:text-pink-300 rounded-2xl">
          <BookOpen size={24} />
        </div>
        <div>
          <h2 className="text-xl font-bold font-serif">Projetos & Livros</h2>
          <p className="text-xs text-stone-600 dark:text-stone-400">
            Seus projetos e livros salvos na sua conta.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setBookDialog({})}
          className="ml-auto flex items-center gap-2 rounded-xl bg-[#4b1d3f] px-4 py-2.5 text-sm font-bold text-white dark:bg-pink-800"
        >
          <Plus size={16} /> Novo livro
        </button>
      </div>
      {error && !readingItem && (
        <p
          role="alert"
          className="rounded-xl bg-red-100 p-3 text-sm text-red-800"
        >
          {error}
        </p>
      )}
      {storyFilter && (
        <button
          type="button"
          onClick={() => setStoryFilter("")}
          className="rounded-xl border border-[#4b1d3f]/20 px-4 py-2 text-sm font-bold dark:border-[#382b47]"
        >
          Ver todos os livros
        </button>
      )}
      {loading ? (
        <p className="text-center py-10 text-sm">Carregando seus projetos…</p>
      ) : visibleProjects.length === 0 ? (
        <p className="text-center py-10 text-sm text-stone-600 dark:text-stone-400">
          Nenhum livro criado ainda.
        </p>
      ) : (
        <div
          className={`grid grid-cols-1 gap-6 ${storyFilter ? "" : "xl:grid-cols-2"}`}
        >
          {visibleProjects.map((project) => {
            const subTab = activeTabMap[project.id] || "chapters";
            const items =
              subTab === "chapters" ? project.chapters : project.drafts;
            return (
              <div
                key={project.id}
                className="bg-[#fcf8f2] dark:bg-[#1a1120] border border-[#4b1d3f]/20 dark:border-[#2e1d3a] rounded-3xl p-6 shadow-xs space-y-4"
              >
                <div className="flex items-start gap-4">
                  {project.coverImage && (
                    <Image
                      src={project.coverImage}
                      alt={`Capa de ${project.title}`}
                      width={288}
                      height={432}
                      unoptimized
                      className="aspect-[2/3] h-auto w-24 shrink-0 rounded-lg bg-[#4b1d3f]/5 object-contain sm:w-32 xl:w-36 dark:bg-white/5"
                    />
                  )}
                  <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                    <span className="text-[10px] font-bold uppercase bg-[#4b1d3f] text-white px-2.5 py-1 rounded-md">
                      {project.genre || "Geral"}
                    </span>{" "}
                    <span className="inline-block rounded-md bg-[#f3ccde]/50 px-2.5 py-1 text-[10px] font-bold text-[#4b1d3f] dark:bg-[#382247] dark:text-pink-100">
                      {storyStatusLabels[project.status]}
                    </span>
                    <h3 className="mt-2 text-lg font-bold font-serif">
                      {project.title}
                    </h3>
                    {project.description && (
                      <p className="mt-1 text-xs text-stone-600 dark:text-stone-400">
                        {project.description}
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <button
                      aria-label={`Editar ${project.title}`}
                      onClick={() => setBookDialog({ story: project })}
                      className="p-1.5 text-stone-600 dark:text-stone-400"
                    >
                      <Edit3 size={15} />
                    </button>
                    <button
                      aria-label={`Excluir ${project.title}`}
                      onClick={(e) => void handleDeleteProject(project.id, e)}
                      className="p-1.5 text-red-400"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
                <div className="flex border-b border-stone-200 dark:border-[#2e1d3a] text-xs font-bold">
                  {(["chapters", "drafts"] as const).map((tab) => (
                    <button
                      key={tab}
                      onClick={() =>
                        setActiveTabMap((prev) => ({
                          ...prev,
                          [project.id]: tab,
                        }))
                      }
                      className={`pb-2 px-3 border-b-2 flex items-center gap-1.5 ${subTab === tab ? "border-[#4b1d3f] text-[#4b1d3f] dark:border-pink-300 dark:text-pink-200" : "border-transparent text-stone-600 dark:text-stone-400"}`}
                    >
                      {tab === "chapters" ? (
                        <FileText size={14} />
                      ) : (
                        <FileCode size={14} />
                      )}
                      {tab === "chapters" ? "Capítulos" : "Rascunhos"} (
                      {project[tab].length})
                    </button>
                  ))}
                </div>
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {items.map((item) => (
                    <div
                      key={item.id}
                      onClick={() => {
                        setReadingItem(item);
                        setError("");
                      }}
                      className="p-3 bg-white dark:bg-[#24172d] border rounded-2xl flex justify-between items-center text-xs cursor-pointer"
                    >
                      <div>
                        <h4 className="font-bold">{item.title}</h4>
                        <p className="text-[10px] text-stone-600 dark:text-stone-400">
                          {chapterStatusLabels[item.status]} · {item.wordCount}{" "}
                          palavras ·{" "}
                          {item.updatedAt
                            ? new Date(item.updatedAt).toLocaleDateString(
                                "pt-BR",
                              )
                            : ""}
                        </p>
                      </div>
                      <div className="flex gap-1">
                        <button
                          aria-label={`Ler ${item.title}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setReadingItem(item);
                            setError("");
                          }}
                          className="p-1.5"
                        >
                          <Eye size={15} />
                        </button>
                        <button
                          type="button"
                          aria-label={`Editar ${item.title}`}
                          onClick={(event) => {
                            event.stopPropagation();
                            onEditChapter(item);
                          }}
                          className="p-1.5"
                        >
                          <Edit3 size={15} />
                        </button>
                        <button
                          aria-label={`Excluir ${item.title}`}
                          onClick={(e) =>
                            void handleDeleteItem(project.id, item, e)
                          }
                          className="p-1.5 text-red-400"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>
                  ))}
                  {items.length === 0 && (
                    <p className="text-center text-xs text-stone-600 dark:text-stone-400 py-4">
                      Nenhum item salvo.
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {bookDialog && (
        <BookDialog
          story={bookDialog.story}
          onClose={() => setBookDialog(null)}
          onSave={async (details) => {
            const edited = bookDialog.story;
            if (edited) {
              const story = await updateStory({ ...edited, ...details });
              setProjects((previous) =>
                previous.map((project) =>
                  project.id === story.id ? { ...project, ...story } : project,
                ),
              );
            } else {
              const story = await createStory(details);
              setProjects((previous) => [
                ...previous,
                { ...story, chapters: [], drafts: [] },
              ]);
            }
          }}
        />
      )}

      {readingItem && (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4 md:p-8">
          <div className="bg-[#fcf8f2] dark:bg-[#1a1120] rounded-3xl p-6 md:p-10 w-full max-w-3xl space-y-6 max-h-[92vh] flex flex-col">
            <div className="flex justify-between border-b pb-4">
              <span className="font-bold">Modo Leitura</span>
              <div className="flex gap-2">
                <button
                  onClick={() => onEditChapter(readingItem)}
                  className="px-3 py-1 rounded-xl text-xs border"
                >
                  Editar
                </button>
                <button
                  aria-label="Fechar"
                  onClick={() => setReadingItem(null)}
                >
                  <X size={20} />
                </button>
              </div>
            </div>
            <div className="flex-grow overflow-y-auto space-y-4">
              <h2 className="text-2xl font-serif font-bold text-center">
                {readingItem.title}
              </h2>
              <div
                className="font-serif text-base leading-relaxed whitespace-pre-wrap"
                dangerouslySetInnerHTML={{
                  __html: sanitizeHtml(readingItem.content || ""),
                }}
              />
            </div>
            <div className="pt-3 border-t text-xs text-stone-600 dark:text-stone-400">
              {chapterStatusLabels[readingItem.status]} ·{" "}
              {readingItem.wordCount} palavras
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
