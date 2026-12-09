"use client";

import { useState, type FormEvent } from "react";
import {
  storyStatusLabels,
  type BookDetails,
  type Story,
} from "@/lib/writing-api";
import { ImageField } from "./ImageField";
import { WorldDialog } from "./WorldDialog";

const inputClass =
  "mt-1 w-full rounded-xl border border-stone-300 bg-white p-2.5 dark:border-[#382b47] dark:bg-[#221a2b]";

export function BookDialog({
  story,
  defaultGenre = "",
  onClose,
  onSave,
}: {
  story?: Story;
  defaultGenre?: string;
  onClose: () => void;
  onSave: (details: BookDetails) => Promise<void>;
}) {
  const [title, setTitle] = useState(story?.title ?? "");
  const [genre, setGenre] = useState(story?.genre ?? defaultGenre);
  const [description, setDescription] = useState(story?.description ?? "");
  const [status, setStatus] = useState<Story["status"]>(
    story?.status ?? "DRAFT",
  );
  const [coverImage, setCoverImage] = useState(story?.coverImage ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !title.trim()) return;
    setBusy(true);
    setError("");
    try {
      await onSave({
        title: title.trim(),
        genre: genre.trim(),
        description,
        status,
        coverImage,
      });
      onClose();
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Não foi possível salvar o livro.",
      );
      setBusy(false);
    }
  }

  return (
    <WorldDialog
      title={story ? "Editar Livro" : "Criar Novo Livro"}
      onClose={onClose}
      busy={busy}
    >
      <form onSubmit={(event) => void save(event)}>
        {error && (
          <p
            role="alert"
            className="mb-3 text-sm text-red-700 dark:text-red-300"
          >
            {error}
          </p>
        )}
        <fieldset disabled={busy} className="space-y-3 text-sm">
          <label className="block font-bold">
            Título
            <input
              className={inputClass}
              required
              maxLength={150}
              placeholder="Ex: Crónicas"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
            />
          </label>
          <label className="block font-bold">
            Gênero
            <input
              className={inputClass}
              maxLength={100}
              placeholder="Ex: Fantasia"
              value={genre}
              onChange={(event) => setGenre(event.target.value)}
            />
          </label>
          <label className="block font-bold">
            Descrição
            <textarea
              className={inputClass}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />
          </label>
          <label className="block font-bold">
            Status do livro
            <select
              className={inputClass}
              value={status}
              onChange={(event) =>
                setStatus(event.target.value as Story["status"])
              }
            >
              {Object.entries(storyStatusLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <ImageField
            label="URL da capa"
            value={coverImage}
            onChange={setCoverImage}
            frame="portrait"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl px-4 py-2"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={!title.trim()}
              className="rounded-xl bg-[#4b1d3f] px-4 py-2 font-bold text-white disabled:opacity-50"
            >
              {busy ? "Salvando…" : story ? "Salvar" : "Criar"}
            </button>
          </div>
        </fieldset>
      </form>
    </WorldDialog>
  );
}
