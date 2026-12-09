"use client";

import { ImageField } from "./ImageField";
import { WorldCatalog } from "./WorldCatalog";
import { WorldDialog } from "./WorldDialog";

import Image from "next/image";

import React, { useState, useEffect, useRef } from "react";
import { loadWorld, worldLabel, type WorldRecord } from "@/lib/world-api";
import { loadStories } from "@/lib/writing-api";
import {
  createCharacter,
  createCharacterRelationship,
  deleteCharacter,
  deleteCharacterRelationship,
  loadCharacterRelationships,
  loadCharacters,
  updateCharacter,
  updateCharacterRelationship,
  type CharacterInput,
  type CharacterRecord,
} from "@/lib/characters-api";
import {
  Search,
  Plus,
  Edit2,
  Trash2,
  Calendar,
  Ruler,
  Weight,
  Brain,
  Star,
  Paperclip,
  X,
  Heart,
  Users,
  BookOpen,
} from "lucide-react";

const characterRoles = [
  "Protagonista",
  "Antagonista",
  "Mentor",
  "Aliado",
  "Secundário",
] as const;

interface Character {
  id: string;
  projectId: string;
  raceId?: string;
  raceName?: string;
  name: string;
  role: (typeof characterRoles)[number];
  age: number;
  height: string;
  weight: string;
  zodiac: string;
  bloodType: string;
  mbti: string;
  imageUrl?: string;
  imageFit?: "cover" | "contain";
  imagePosition?: string;
  appearance: string[];
  personality: string;
  motivation: string;
  background: string;
  likes: string[];
  dislikes: string[];
  drinks: string[];
  motto: string;
  shortNote: string;
}

interface Relationship {
  id: string;
  projectId: string;
  character1Id: string;
  character2Id: string;
  type: string;
  description: string;
  level: number;
}

interface ProjectMinimal {
  id: string;
  title: string;
}

const splitValues = (value?: string | null) =>
  value
    ? value
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean)
    : [];

const relationshipTypes = [
  "Aliado",
  "Rival",
  "Mentor",
  "Família",
  "Par Romântico",
  "Inimigo",
];
const narrativeFields = [
  { key: "personality", label: "Personalidade" },
  { key: "motivation", label: "Motivação" },
  { key: "background", label: "História de vida" },
] as const;

const toCharacter = (record: CharacterRecord): Character => ({
  id: record.id,
  projectId: record.story.id,
  name: record.name,
  raceId: record.race?.id,
  raceName: record.race?.name,
  role: (record.role || "Secundário") as Character["role"],
  age: record.age ?? 0,
  height: record.height || "",
  weight: record.weight || "",
  zodiac: record.zodiac || "",
  bloodType: record.bloodType || "",
  mbti: record.mbti || "",
  imageUrl: record.characterImage || undefined,
  imageFit: record.imageFit || "cover",
  imagePosition: record.imagePosition || "center",
  appearance: splitValues(record.appearance),
  personality: record.personality || "",
  motivation: record.motivation || "",
  background: record.background || "",
  likes: splitValues(record.likes),
  dislikes: splitValues(record.dislikes),
  drinks: splitValues(record.drinks),
  motto: record.motto || "",
  shortNote: record.notes || "",
});

export function CharactersSection() {
  const [activeTab, setActiveTab] = useState<"characters" | "relationships">(
    "characters",
  );
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("Todos");
  const [linkedCharacterId, setLinkedCharacterId] = useState("");

  const [projects, setProjects] = useState<ProjectMinimal[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState("");

  useEffect(() => {
    loadStories()
      .then((loaded) => {
        setProjects(loaded.map(({ id, title }) => ({ id, title })));
        if (loaded[0]) setSelectedProjectId(loaded[0].id);
      })
      .catch(() => setProjects([]));
  }, []);

  const [races, setRaces] = useState<WorldRecord[]>([]);
  const [characters, setCharacters] = useState<Character[]>([]);
  const [relationships, setRelationships] = useState<Relationship[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    loadCharacters()
      .then((loaded) => setCharacters(loaded.map(toCharacter)))
      .catch(() => setError("Não foi possível carregar os personagens."));
  }, []);

  useEffect(() => {
    if (!selectedProjectId) return;

    let active = true;
    loadCharacterRelationships(selectedProjectId)
      .then((loaded) => {
        if (active) {
          setRelationships(
            loaded.map((relationship) => ({
              id: relationship.id,
              projectId: relationship.storyId,
              character1Id: relationship.sourceCharacterId,
              character2Id: relationship.targetCharacterId,
              type: relationship.type,
              description: relationship.description || "",
              level: relationship.level,
            })),
          );
        }
      })
      .catch(() => {
        if (active) setError("Não foi possível carregar os relacionamentos.");
      });
    return () => {
      active = false;
    };
  }, [selectedProjectId]);

  useEffect(() => {
    if (!selectedProjectId) return;
    let active = true;
    loadWorld("races", selectedProjectId)
      .then((rows) => {
        if (active) setRaces(rows);
      })
      .catch((reason) => {
        if (active)
          setError(
            reason instanceof Error
              ? reason.message
              : "Não foi possível carregar as raças.",
          );
      });
    return () => {
      active = false;
    };
  }, [selectedProjectId]);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isRelModalOpen, setIsRelModalOpen] = useState(false);
  const [editingRelId, setEditingRelId] = useState<string | null>(null);
  const [isSavingCharacter, setIsSavingCharacter] = useState(false);
  const [isSavingRelationship, setIsSavingRelationship] = useState(false);
  const characterSaveInFlight = useRef(false);
  const relationshipSaveInFlight = useRef(false);

  const initialCharData = {
    name: "",
    raceId: "",
    role: "Protagonista" as Character["role"],
    age: 20,
    height: "",
    weight: "",
    zodiac: "",
    bloodType: "",
    mbti: "",
    imageUrl: "",
    imageFit: "cover" as "cover" | "contain",
    imagePosition: "center",
    appearance: "",
    personality: "",
    motivation: "",
    background: "",
    likes: "",
    dislikes: "",
    drinks: "",
    motto: "",
    shortNote: "",
  };
  const [formData, setFormData] = useState(initialCharData);
  const [relFormData, setRelFormData] = useState({
    character1Id: "",
    character2Id: "",
    type: "",
    description: "",
    level: 5,
  });

  const currentChars = characters.filter(
    (c) => (c.projectId || "1") === selectedProjectId,
  );
  const currentRels = relationships.filter(
    (r) => (r.projectId || "1") === selectedProjectId,
  );
  const linkedCharacter = currentChars.find(
    (character) => character.id === linkedCharacterId,
  );
  const visibleRels = linkedCharacter
    ? currentRels.filter(
        (relationship) =>
          relationship.character1Id === linkedCharacter.id ||
          relationship.character2Id === linkedCharacter.id,
      )
    : currentRels;

  const handleOpenCharModal = (char?: Character) => {
    setError("");
    if (char) {
      setEditingId(char.id);
      setFormData({
        ...char,
        raceId: char.raceId || "",
        bloodType: char.bloodType || "",
        appearance: char.appearance ? char.appearance.join(", ") : "",
        likes: char.likes ? char.likes.join(", ") : "",
        dislikes: char.dislikes ? char.dislikes.join(", ") : "",
        drinks: char.drinks ? char.drinks.join(", ") : "",
        imageUrl: char.imageUrl || "",
        imageFit: char.imageFit || "cover",
        imagePosition: char.imagePosition || "center",
      });
    } else {
      setEditingId(null);
      setFormData(initialCharData);
    }
    setIsModalOpen(true);
  };

  const handleSaveChar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (characterSaveInFlight.current) return;
    if (!selectedProjectId) {
      setError(
        "Crie ou selecione uma história antes de adicionar personagens.",
      );
      return;
    }
    if (!formData.name.trim()) {
      setError("Informe o nome do personagem.");
      return;
    }
    characterSaveInFlight.current = true;
    setIsSavingCharacter(true);
    setError("");
    const splitArr = (str: string) =>
      str
        .split(",")
        .map((value) => value.trim())
        .filter(Boolean);
    const input: CharacterInput = {
      story: { id: selectedProjectId },
      race: formData.raceId ? { id: formData.raceId } : null,
      name: formData.name.trim(),
      role: formData.role,
      age: Number(formData.age) || 0,
      height: formData.height,
      weight: formData.weight,
      zodiac: formData.zodiac,
      bloodType: formData.bloodType,
      mbti: formData.mbti,
      characterImage: formData.imageUrl || undefined,
      imageFit: formData.imageFit,
      imagePosition: formData.imagePosition,
      appearance: splitArr(formData.appearance).join(", "),
      personality: formData.personality.trim(),
      motivation: formData.motivation.trim(),
      background: formData.background.trim(),
      likes: splitArr(formData.likes).join(", "),
      dislikes: splitArr(formData.dislikes).join(", "),
      drinks: splitArr(formData.drinks).join(", "),
      motto: formData.motto,
      notes: formData.shortNote,
    };
    try {
      const saved = editingId
        ? await updateCharacter(editingId, input)
        : await createCharacter(input);
      const mapped: Character = {
        id: saved.id,
        projectId: saved.storyId,
        raceId: input.race?.id,
        raceName: races.find((race) => race.id === input.race?.id)?.name as
          | string
          | undefined,
        name: input.name,
        role: input.role as Character["role"],
        age: input.age,
        height: input.height,
        weight: input.weight,
        zodiac: input.zodiac,
        bloodType: input.bloodType,
        mbti: input.mbti,
        imageUrl: input.characterImage,
        imageFit: input.imageFit,
        imagePosition: input.imagePosition,
        appearance: splitValues(input.appearance),
        personality: input.personality,
        motivation: input.motivation,
        background: input.background,
        likes: splitValues(input.likes),
        dislikes: splitValues(input.dislikes),
        drinks: splitValues(input.drinks),
        motto: input.motto,
        shortNote: input.notes,
      };
      setCharacters((previous) =>
        editingId
          ? previous.map((character) =>
              character.id === editingId ? mapped : character,
            )
          : [mapped, ...previous],
      );
      setError("");
      setIsModalOpen(false);
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "Não foi possível salvar o personagem. Tente novamente.",
      );
    } finally {
      characterSaveInFlight.current = false;
      setIsSavingCharacter(false);
    }
  };

  const handleDeleteChar = async (id: string) => {
    if (!confirm("Eliminar esta ficha?")) return;
    try {
      await deleteCharacter(id);
      setCharacters((previous) =>
        previous.filter((character) => character.id !== id),
      );
      setRelationships((previous) =>
        previous.filter(
          (relationship) =>
            relationship.character1Id !== id &&
            relationship.character2Id !== id,
        ),
      );
      setError("");
    } catch {
      setError("Não foi possível excluir o personagem.");
    }
  };

  const handleOpenRelModal = (rel?: Relationship) => {
    setError("");
    if (rel) {
      setEditingRelId(rel.id);
      setRelFormData({
        character1Id: rel.character1Id,
        character2Id: rel.character2Id,
        type: rel.type,
        description: rel.description,
        level: rel.level,
      });
    } else {
      const sourceId = linkedCharacter?.id || currentChars[0]?.id || "";
      setEditingRelId(null);
      setRelFormData({
        character1Id: sourceId,
        character2Id:
          currentChars.find((character) => character.id !== sourceId)?.id || "",
        type: "",
        description: "",
        level: 5,
      });
    }
    setIsRelModalOpen(true);
  };

  const handleSaveRel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (relationshipSaveInFlight.current) return;
    if (!selectedProjectId) {
      setError("Selecione uma história antes de adicionar um relacionamento.");
      return;
    }
    if (!relFormData.character1Id || !relFormData.character2Id) {
      setError("Selecione os dois personagens do relacionamento.");
      return;
    }
    if (!relFormData.type.trim()) {
      setError("Informe o tipo de relacionamento.");
      return;
    }
    if (relFormData.character1Id === relFormData.character2Id) {
      setError(
        "Escolha dois personagens diferentes para criar o relacionamento.",
      );
      return;
    }
    relationshipSaveInFlight.current = true;
    setIsSavingRelationship(true);
    setError("");
    const input = {
      sourceCharacterId: relFormData.character1Id,
      targetCharacterId: relFormData.character2Id,
      type: relFormData.type.trim(),
      description: relFormData.description,
      level: relFormData.level,
    };
    try {
      const saved = editingRelId
        ? await updateCharacterRelationship(
            selectedProjectId,
            editingRelId,
            input,
          )
        : await createCharacterRelationship(selectedProjectId, input);
      const mapped: Relationship = {
        id: saved.id,
        projectId: saved.storyId,
        character1Id: saved.sourceCharacterId,
        character2Id: saved.targetCharacterId,
        type: saved.type,
        description: saved.description || "",
        level: saved.level,
      };
      setRelationships((previous) =>
        editingRelId
          ? previous.map((relationship) =>
              relationship.id === editingRelId ? mapped : relationship,
            )
          : [mapped, ...previous],
      );
      setError("");
      setIsRelModalOpen(false);
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "Não foi possível salvar o relacionamento.",
      );
    } finally {
      relationshipSaveInFlight.current = false;
      setIsSavingRelationship(false);
    }
  };

  const handleDeleteRel = async (relationship: Relationship) => {
    try {
      await deleteCharacterRelationship(
        relationship.projectId,
        relationship.id,
      );
      setRelationships((previous) =>
        previous.filter((item) => item.id !== relationship.id),
      );
      setError("");
    } catch {
      setError("Não foi possível excluir o relacionamento.");
    }
  };

  const filteredChars = currentChars.filter(
    (c) =>
      c.name.toLowerCase().includes(search.toLowerCase()) &&
      (filter === "Todos" || c.role === filter),
  );

  return (
    <div className="space-y-4 font-sans text-stone-900 dark:text-stone-100">
      {/* NAVEGAÇÃO SUPERIOR */}
      <div className="flex flex-wrap justify-between items-center border-b border-[#4b1d3f]/20 dark:border-[#2e1d3a] pb-2 gap-2">
        <div className="flex gap-2">
          <button
            onClick={() => {
              setLinkedCharacterId("");
              setActiveTab("characters");
            }}
            className={`pb-1 px-2.5 font-bold text-xs flex items-center gap-1.5 border-b-2 transition-colors ${activeTab === "characters" ? "border-[#4b1d3f] dark:border-pink-300 text-[#4b1d3f] dark:text-pink-300" : "border-transparent text-stone-600 dark:text-stone-400"}`}
          >
            <Users size={14} /> Fichas ({currentChars.length})
          </button>
          <button
            onClick={() => {
              setLinkedCharacterId("");
              setActiveTab("relationships");
            }}
            className={`pb-1 px-2.5 font-bold text-xs flex items-center gap-1.5 border-b-2 transition-colors ${activeTab === "relationships" ? "border-[#4b1d3f] dark:border-pink-300 text-[#4b1d3f] dark:text-pink-300" : "border-transparent text-stone-600 dark:text-stone-400"}`}
          >
            <Heart size={14} /> Relacionamentos ({currentRels.length})
          </button>
        </div>
        <div className="flex items-center gap-1.5 bg-[#fcf8f2] dark:bg-[#1a1120] px-2.5 py-1 rounded-xl border border-[#4b1d3f]/20 dark:border-[#2e1d3a]">
          <BookOpen size={14} className="text-[#4b1d3f] dark:text-pink-300" />
          <select
            value={selectedProjectId}
            onChange={(e) => {
              setLinkedCharacterId("");
              setSelectedProjectId(e.target.value);
            }}
            className="bg-transparent text-xs font-bold focus:outline-none cursor-pointer"
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id} className="dark:bg-[#1a1120]">
                {p.title}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-800"
        >
          {error}
        </p>
      )}

      {activeTab === "characters" && (
        <>
          {/* BARRA DE PESQUISA */}
          <div className="bg-[#fcf8f2] dark:bg-[#1a1321] p-3 rounded-2xl border border-[#4b1d3f]/20 dark:border-[#382b47] flex flex-col sm:flex-row gap-3 items-center justify-between shadow-xs">
            <div className="relative w-full sm:w-64">
              <Search
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-stone-600 dark:text-stone-400"
                size={14}
              />
              <input
                type="text"
                placeholder="Pesquisar ficha..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 bg-white dark:bg-[#221a2b] border border-[#4b1d3f]/20 dark:border-[#382b47] rounded-xl text-xs focus:outline-none"
              />
            </div>
            <div className="flex flex-wrap gap-1">
              {["Todos", ...characterRoles].map((cat) => (
                <button
                  key={cat}
                  onClick={() => setFilter(cat)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${filter === cat ? "bg-[#4b1d3f] text-white dark:bg-pink-800" : "bg-white/80 dark:bg-[#221a2b] text-stone-700 dark:text-stone-300"}`}
                >
                  {cat}
                </button>
              ))}
            </div>
            <button
              onClick={() => handleOpenCharModal()}
              className="bg-[#4b1d3f] hover:bg-[#38142f] dark:bg-pink-800 dark:hover:bg-pink-900 text-white px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 shrink-0 transition-all"
            >
              <Plus size={14} /> Criar Ficha
            </button>
          </div>

          {/* GRELHA */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredChars.map((char) => (
              <div
                key={char.id}
                className="relative bg-[#fcf8f2] dark:bg-[#1a1321] border-2 border-[#4b1d3f]/15 dark:border-[#382b47] rounded-3xl p-5 shadow-xs space-y-3 flex flex-col justify-between transition-colors duration-300"
              >
                <div className="absolute top-4 right-4 flex gap-1 z-10">
                  <button
                    aria-label={`Editar ficha ${char.name}`}
                    onClick={() => handleOpenCharModal(char)}
                    className="p-1 bg-white/80 dark:bg-[#221a2b] border border-stone-200 dark:border-[#382b47] rounded-lg text-stone-600 dark:text-stone-300 hover:text-[#4b1d3f] dark:hover:text-pink-200"
                  >
                    <Edit2 size={13} />
                  </button>
                  <button
                    aria-label={`Excluir ficha ${char.name}`}
                    onClick={() => handleDeleteChar(char.id)}
                    className="p-1 bg-white/80 dark:bg-[#221a2b] border border-stone-200 dark:border-[#382b47] rounded-lg text-red-600 dark:text-red-300 hover:text-red-700 dark:hover:text-red-200"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>

                <div className="space-y-3">
                  <div className="flex gap-3 items-start">
                    <div className="relative bg-white dark:bg-[#221a2b] p-1.5 pb-5 rounded-md shadow-xs border border-stone-200 dark:border-[#382b47] shrink-0 w-28">
                      <Paperclip
                        size={14}
                        className="absolute -top-2 left-1/2 -translate-x-1/2 text-stone-600 dark:text-stone-400"
                      />
                      <div className="relative aspect-[3/4] w-full overflow-hidden bg-stone-100 dark:bg-[#1a1321] border border-stone-200 dark:border-[#382b47] rounded-xs">
                        {char.imageUrl ? (
                          <Image
                            src={char.imageUrl}
                            alt={char.name}
                            fill
                            sizes="112px"
                            unoptimized
                            style={{
                              objectFit: char.imageFit || "cover",
                              objectPosition: char.imagePosition || "center",
                            }}
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-[10px] text-stone-600 dark:text-stone-400">
                            Sem foto
                          </div>
                        )}
                      </div>
                      <div className="mt-1.5 text-center">
                        <span className="px-1.5 py-0.5 text-[9px] font-bold bg-[#4b1d3f] dark:bg-pink-800 text-white rounded-md">
                          {char.role}
                        </span>
                      </div>
                    </div>

                    <div className="flex-grow space-y-2 pr-12">
                      <h3 className="text-xl font-bold font-serif text-stone-900 dark:text-stone-100 leading-tight">
                        {char.name}
                      </h3>
                      {char.raceId && (
                        <p className="mt-1 text-xs text-stone-600 dark:text-stone-300">
                          Raça:{" "}
                          {races.find((race) => race.id === char.raceId)
                            ? worldLabel(
                                races.find((race) => race.id === char.raceId)!,
                              )
                            : char.raceName || "Raça cadastrada"}
                        </p>
                      )}
                      <div className="bg-white/80 dark:bg-[#221a2b] p-2.5 rounded-2xl border border-stone-200/80 dark:border-[#382b47] grid grid-cols-2 gap-1.5 text-[11px] font-serif text-stone-800 dark:text-stone-200">
                        <span>
                          <Calendar
                            size={11}
                            className="inline mr-1 text-[#4b1d3f] dark:text-pink-300"
                          />
                          {char.age} anos
                        </span>
                        <span>
                          <Ruler
                            size={11}
                            className="inline mr-1 text-[#4b1d3f] dark:text-pink-300"
                          />
                          {char.height || "-"}
                        </span>
                        <span>
                          <Weight
                            size={11}
                            className="inline mr-1 text-[#4b1d3f] dark:text-pink-300"
                          />
                          {char.weight || "-"}
                        </span>
                        <span>
                          <Star
                            size={11}
                            className="inline mr-1 text-[#4b1d3f] dark:text-pink-300"
                          />
                          {char.zodiac || "-"}
                        </span>
                        <span className="col-span-2 pt-1 border-t border-stone-100 dark:border-[#382b47]">
                          <Brain
                            size={11}
                            className="inline mr-1 text-[#4b1d3f] dark:text-pink-300"
                          />
                          MBTI: {char.mbti || "-"}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    <div className="bg-white/80 dark:bg-[#221a2b] p-2.5 rounded-2xl border border-stone-200/80 dark:border-[#382b47]">
                      <h4 className="font-bold text-[10px] text-[#4b1d3f] dark:text-pink-300 uppercase tracking-wider mb-0.5">
                        APARÊNCIA
                      </h4>
                      <p className="text-stone-700 dark:text-stone-300 line-clamp-2">
                        {char.appearance.join(", ") || "-"}
                      </p>
                    </div>
                    <div className="bg-white/80 dark:bg-[#221a2b] p-2.5 rounded-2xl border border-stone-200/80 dark:border-[#382b47] space-y-0.5">
                      <div>
                        <strong className="text-[10px] text-[#4b1d3f] dark:text-pink-300">
                          Gosta:
                        </strong>{" "}
                        <span className="text-stone-700 dark:text-stone-300 truncate block">
                          {char.likes.join(", ") || "-"}
                        </span>
                      </div>
                      <div>
                        <strong className="text-[10px] text-red-600 dark:text-red-400">
                          Não Gosta:
                        </strong>{" "}
                        <span className="text-stone-700 dark:text-stone-300 truncate block">
                          {char.dislikes.join(", ") || "-"}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="bg-[#FFF8D6] dark:bg-[#2a2212] text-stone-900 dark:text-amber-100 p-2.5 rounded-2xl border border-amber-200/80 dark:border-amber-900/40 text-[11px] font-serif shadow-2xs">
                    <strong className="text-amber-900 dark:text-amber-300">
                      Nota:
                    </strong>{" "}
                    {char.shortNote || "Sem notas."}
                  </div>
                </div>

                {char.motto && (
                  <div className="p-2 bg-white/70 dark:bg-[#221a2b] rounded-2xl border border-stone-200/80 dark:border-[#382b47] text-center text-[11px] font-serif italic text-stone-800 dark:text-stone-200 truncate">
                    &ldquo;{char.motto}&rdquo;
                  </div>
                )}
                {narrativeFields.map(
                  ({ key, label }) =>
                    char[key] && (
                      <p
                        key={key}
                        className="whitespace-pre-wrap break-words text-xs"
                      >
                        <strong>{label}</strong>
                        <br />
                        {char[key]}
                      </p>
                    ),
                )}
                {char.drinks.length > 0 && (
                  <p className="break-words text-xs">
                    <strong>Bebidas</strong> {char.drinks.join(", ")}
                  </p>
                )}
                <button
                  type="button"
                  aria-label={`Vínculos de ${char.name}`}
                  onClick={() => {
                    setLinkedCharacterId(char.id);
                    setActiveTab("relationships");
                  }}
                  className="inline-flex w-fit items-center gap-1.5 rounded-lg border border-[#4b1d3f]/20 px-2.5 py-1.5 text-xs font-bold dark:border-[#382b47]"
                >
                  <Heart size={14} /> Vínculos
                </button>
              </div>
            ))}
          </div>
        </>
      )}

      {/* MAPA DE RELACIONAMENTOS */}
      {activeTab === "relationships" && (
        <div className="space-y-4">
          <div className="bg-[#fcf8f2] dark:bg-[#1a1321] p-3 rounded-2xl border border-[#4b1d3f]/20 dark:border-[#382b47] flex flex-wrap justify-between items-center gap-3">
            <h3 className="font-bold text-xs text-stone-900 dark:text-stone-100 font-serif">
              {linkedCharacter
                ? `Vínculos de ${linkedCharacter.name}`
                : "Mapa de Relacionamentos"}
            </h3>
            <button
              onClick={() => handleOpenRelModal()}
              disabled={currentChars.length < 2}
              className="bg-[#4b1d3f] hover:bg-[#38142f] dark:bg-pink-800 disabled:opacity-50 text-white px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 transition-all"
            >
              <Plus size={14} /> Adicionar Relacionamento
            </button>
          </div>
          {visibleRels.length === 0 && (
            <p className="text-sm text-stone-600 dark:text-stone-400">
              Nenhum relacionamento cadastrado.
            </p>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {visibleRels.map((rel) => {
              const c1 = currentChars.find((c) => c.id === rel.character1Id);
              const c2 = currentChars.find((c) => c.id === rel.character2Id);
              if (!c1 || !c2) return null;
              return (
                <div
                  key={rel.id}
                  className="bg-[#fcf8f2] dark:bg-[#1a1321] border-2 border-[#4b1d3f]/15 dark:border-[#382b47] rounded-2xl p-3 space-y-2 relative shadow-xs"
                >
                  <div className="absolute top-2 right-2 flex gap-1 z-10">
                    <button
                      aria-label={`Editar relacionamento ${rel.type}`}
                      onClick={() => handleOpenRelModal(rel)}
                      className="p-1 text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100"
                    >
                      <Edit2 size={13} />
                    </button>
                    <button
                      aria-label={`Excluir relacionamento ${rel.type}`}
                      onClick={() => handleDeleteRel(rel)}
                      className="p-1 text-red-600 dark:text-red-300 hover:text-red-700 dark:hover:text-red-200"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>

                  <div className="flex items-center justify-between text-xs gap-2 px-1">
                    <div className="flex items-center gap-2 max-w-[110px]">
                      <div className="relative w-12 aspect-[3/4] rounded-xs overflow-hidden bg-stone-100 dark:bg-[#1a1321] border border-stone-200 dark:border-[#382b47] shrink-0 shadow-xs">
                        {c1.imageUrl ? (
                          <Image
                            src={c1.imageUrl}
                            alt={c1.name}
                            fill
                            sizes="48px"
                            unoptimized
                            style={{
                              objectFit: c1.imageFit || "cover",
                              objectPosition: c1.imagePosition || "center",
                            }}
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-[8px] text-stone-600 dark:text-stone-400">
                            -
                          </div>
                        )}
                      </div>
                      <span className="font-bold truncate text-[11px]">
                        {c1.name}
                      </span>
                    </div>

                    <span className="px-2.5 py-0.5 bg-[#4b1d3f] dark:bg-pink-800 text-white rounded-md text-[10px] font-bold shrink-0">
                      {rel.type}
                    </span>

                    <div className="flex items-center gap-2 max-w-[110px] flex-row-reverse text-right">
                      <div className="relative w-12 aspect-[3/4] rounded-xs overflow-hidden bg-stone-100 dark:bg-[#1a1321] border border-stone-200 dark:border-[#382b47] shrink-0 shadow-xs">
                        {c2.imageUrl ? (
                          <Image
                            src={c2.imageUrl}
                            alt={c2.name}
                            fill
                            sizes="48px"
                            unoptimized
                            style={{
                              objectFit: c2.imageFit || "cover",
                              objectPosition: c2.imagePosition || "center",
                            }}
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-[8px] text-stone-600 dark:text-stone-400">
                            -
                          </div>
                        )}
                      </div>
                      <span className="font-bold truncate text-[11px]">
                        {c2.name}
                      </span>
                    </div>
                  </div>

                  <p className="text-center text-xs text-stone-600 dark:text-stone-300">
                    Nível {rel.level}/10
                  </p>
                  {rel.description && (
                    <p className="text-[11px] text-stone-700 dark:text-stone-300 bg-white/80 dark:bg-[#221a2b] p-2 rounded-xl border border-stone-200 dark:border-[#382b47]">
                      {rel.description}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
          {linkedCharacter && (
            <WorldCatalog
              key={linkedCharacter.id}
              kind="character-organizations"
              storyId={selectedProjectId}
              characterId={linkedCharacter.id}
            />
          )}
        </div>
      )}

      {/* MODAL FICHA */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-[#fcf8f2] dark:bg-[#1a1321] border border-[#4b1d3f]/30 dark:border-[#382b47] rounded-3xl p-6 w-full max-w-lg max-h-[90vh] overflow-y-auto space-y-3 text-stone-900 dark:text-stone-100 shadow-2xl text-xs">
            <div className="flex justify-between items-center border-b border-[#4b1d3f]/20 dark:border-[#382b47] pb-3">
              <h3 className="font-bold text-sm font-serif">
                {editingId ? "Editar Ficha" : "Criar Nova Ficha"}
              </h3>
              <button
                type="button"
                disabled={isSavingCharacter}
                onClick={() => setIsModalOpen(false)}
              >
                <X size={16} />
              </button>
            </div>

            {error && (
              <p
                role="alert"
                aria-live="polite"
                className="rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-800"
              >
                {error}
              </p>
            )}

            <form onSubmit={handleSaveChar} className="space-y-2.5">
              <label className="block text-xs font-bold">
                Raça
                <select
                  value={formData.raceId}
                  onChange={(event) =>
                    setFormData({ ...formData, raceId: event.target.value })
                  }
                  className="mt-2 w-full rounded-xl border border-[#4b1d3f]/20 bg-white p-2.5 dark:border-[#382b47] dark:bg-[#221a2b]"
                >
                  <option value="">Sem raça definida</option>
                  {races
                    .filter((race) => race.story.id === selectedProjectId)
                    .map((race) => (
                      <option key={race.id} value={race.id}>
                        {worldLabel(race)}
                      </option>
                    ))}
                </select>
                <span className="mt-1 block font-normal text-stone-600 dark:text-stone-300">
                  Cadastre as raças deste livro em Universo / Mundo.
                </span>
              </label>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  placeholder="Nome"
                  required
                  value={formData.name}
                  onChange={(e) =>
                    setFormData({ ...formData, name: e.target.value })
                  }
                  className="p-2.5 bg-white dark:bg-[#221a2b] border border-stone-300 dark:border-[#382b47] rounded-xl text-stone-900 dark:text-stone-100"
                />
                <select
                  aria-label="Papel na história"
                  value={formData.role}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      role: e.target.value as Character["role"],
                    })
                  }
                  className="p-2.5 bg-white dark:bg-[#221a2b] border border-stone-300 dark:border-[#382b47] rounded-xl text-stone-900 dark:text-stone-100"
                >
                  {characterRoles.map((r) => (
                    <option key={r} value={r} className="dark:bg-[#221a2b]">
                      {r}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <input
                  type="number"
                  placeholder="Idade"
                  value={formData.age}
                  onChange={(e) =>
                    setFormData({ ...formData, age: Number(e.target.value) })
                  }
                  className="p-2.5 bg-white dark:bg-[#221a2b] border border-stone-300 dark:border-[#382b47] rounded-xl text-stone-900 dark:text-stone-100"
                />
                <input
                  type="text"
                  placeholder="Altura"
                  value={formData.height}
                  onChange={(e) =>
                    setFormData({ ...formData, height: e.target.value })
                  }
                  className="p-2.5 bg-white dark:bg-[#221a2b] border border-stone-300 dark:border-[#382b47] rounded-xl text-stone-900 dark:text-stone-100"
                />
                <input
                  type="text"
                  placeholder="Peso"
                  value={formData.weight}
                  onChange={(e) =>
                    setFormData({ ...formData, weight: e.target.value })
                  }
                  className="p-2.5 bg-white dark:bg-[#221a2b] border border-stone-300 dark:border-[#382b47] rounded-xl text-stone-900 dark:text-stone-100"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  placeholder="Signo"
                  value={formData.zodiac}
                  onChange={(e) =>
                    setFormData({ ...formData, zodiac: e.target.value })
                  }
                  className="p-2.5 bg-white dark:bg-[#221a2b] border border-stone-300 dark:border-[#382b47] rounded-xl text-stone-900 dark:text-stone-100"
                />
                <input
                  type="text"
                  placeholder="MBTI"
                  value={formData.mbti}
                  onChange={(e) =>
                    setFormData({ ...formData, mbti: e.target.value })
                  }
                  className="p-2.5 bg-white dark:bg-[#221a2b] border border-stone-300 dark:border-[#382b47] rounded-xl text-stone-900 dark:text-stone-100"
                />
              </div>

              <div className="space-y-1.5 p-3 bg-white/60 dark:bg-[#221a2b]/50 rounded-2xl border border-stone-300 dark:border-[#382b47]">
                <ImageField
                  label="URL da fotografia"
                  value={formData.imageUrl || ""}
                  onChange={(imageUrl) =>
                    setFormData((previous) => ({ ...previous, imageUrl }))
                  }
                  frame="square"
                />
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <select
                    value={formData.imageFit}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        imageFit: e.target.value as "cover" | "contain",
                      })
                    }
                    className="w-full p-2 bg-white dark:bg-[#221a2b] border border-stone-300 dark:border-[#382b47] rounded-xl text-[11px]"
                  >
                    <option value="cover">Preencher (Cover)</option>
                    <option value="contain">Ajustar Completo (Contain)</option>
                  </select>
                  <select
                    value={formData.imagePosition}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        imagePosition: e.target.value,
                      })
                    }
                    className="w-full p-2 bg-white dark:bg-[#221a2b] border border-stone-300 dark:border-[#382b47] rounded-xl text-[11px]"
                  >
                    <option value="center">Centro</option>
                    <option value="top">Topo</option>
                    <option value="bottom">Fundo</option>
                  </select>
                </div>
              </div>

              <input
                type="text"
                placeholder="Aparência (separada por vírgulas)"
                value={formData.appearance}
                onChange={(e) =>
                  setFormData({ ...formData, appearance: e.target.value })
                }
                className="w-full p-2.5 bg-white dark:bg-[#221a2b] border border-stone-300 dark:border-[#382b47] rounded-xl text-stone-900 dark:text-stone-100"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  placeholder="Gosta (vírgulas)"
                  value={formData.likes}
                  onChange={(e) =>
                    setFormData({ ...formData, likes: e.target.value })
                  }
                  className="p-2.5 bg-white dark:bg-[#221a2b] border border-stone-300 dark:border-[#382b47] rounded-xl text-stone-900 dark:text-stone-100"
                />
                <input
                  type="text"
                  placeholder="Não Gosta (vírgulas)"
                  value={formData.dislikes}
                  onChange={(e) =>
                    setFormData({ ...formData, dislikes: e.target.value })
                  }
                  className="p-2.5 bg-white dark:bg-[#221a2b] border border-stone-300 dark:border-[#382b47] rounded-xl text-stone-900 dark:text-stone-100"
                />
              </div>
              <input
                type="text"
                placeholder="Frase / Lema"
                value={formData.motto}
                onChange={(e) =>
                  setFormData({ ...formData, motto: e.target.value })
                }
                className="w-full p-2.5 bg-white dark:bg-[#221a2b] border border-stone-300 dark:border-[#382b47] rounded-xl text-stone-900 dark:text-stone-100"
              />
              {narrativeFields.map(({ key, label }) => (
                <label key={key} className="block space-y-1 font-semibold">
                  {label}
                  <textarea
                    rows={2}
                    value={formData[key]}
                    onChange={(e) =>
                      setFormData({ ...formData, [key]: e.target.value })
                    }
                    className="w-full rounded-xl border border-stone-300 bg-white p-2.5 font-normal dark:border-[#382b47] dark:bg-[#221a2b]"
                  />
                </label>
              ))}
              <label className="block space-y-1 font-semibold">
                Bebidas
                <input
                  value={formData.drinks}
                  onChange={(e) =>
                    setFormData({ ...formData, drinks: e.target.value })
                  }
                  placeholder="Separe por vírgulas"
                  className="w-full rounded-xl border border-stone-300 bg-white p-2.5 font-normal dark:border-[#382b47] dark:bg-[#221a2b]"
                />
              </label>
              <textarea
                placeholder="Nota Rápida"
                rows={2}
                value={formData.shortNote}
                onChange={(e) =>
                  setFormData({ ...formData, shortNote: e.target.value })
                }
                className="w-full p-2.5 bg-white dark:bg-[#221a2b] border border-stone-300 dark:border-[#382b47] rounded-xl text-stone-900 dark:text-stone-100"
              />

              <div className="flex justify-end gap-2 pt-3 border-t border-[#4b1d3f]/20 dark:border-[#382b47]">
                <button
                  type="button"
                  disabled={isSavingCharacter}
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 bg-stone-200 dark:bg-stone-800 rounded-xl font-semibold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSavingCharacter}
                  className="px-4 py-2 bg-[#4b1d3f] dark:bg-pink-800 text-white rounded-xl font-bold"
                >
                  {isSavingCharacter ? "Salvando..." : "Guardar"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL RELACIONAMENTO */}
      {isRelModalOpen && (
        <WorldDialog
          title={editingRelId ? "Editar Relacionamento" : "Novo Relacionamento"}
          busy={isSavingRelationship}
          onClose={() => setIsRelModalOpen(false)}
        >
          {error && (
            <p
              role="alert"
              aria-live="polite"
              className="rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-800"
            >
              {error}
            </p>
          )}
          <form onSubmit={handleSaveRel} className="mt-3 space-y-3 text-xs">
            <select
              aria-label="Personagem de origem"
              value={relFormData.character1Id}
              disabled={
                isSavingRelationship ||
                linkedCharacter?.id === relFormData.character1Id
              }
              onChange={(e) => {
                const sourceId = e.target.value;
                setRelFormData({
                  ...relFormData,
                  character1Id: sourceId,
                  character2Id:
                    sourceId === relFormData.character2Id
                      ? relFormData.character1Id
                      : relFormData.character2Id,
                });
              }}
              className="w-full p-2.5 bg-white dark:bg-[#221a2b] border border-stone-300 dark:border-[#382b47] rounded-xl"
            >
              {currentChars
                .filter(
                  (c) => !linkedCharacter || c.id !== relFormData.character2Id,
                )
                .map((c) => (
                  <option key={c.id} value={c.id} className="dark:bg-[#221a2b]">
                    {c.name}
                  </option>
                ))}
            </select>
            <select
              aria-label="Personagem de destino"
              value={relFormData.character2Id}
              disabled={
                isSavingRelationship ||
                linkedCharacter?.id === relFormData.character2Id
              }
              onChange={(e) =>
                setRelFormData({
                  ...relFormData,
                  character2Id: e.target.value,
                })
              }
              className="w-full p-2.5 bg-white dark:bg-[#221a2b] border border-stone-300 dark:border-[#382b47] rounded-xl"
            >
              {currentChars
                .filter((c) => c.id !== relFormData.character1Id)
                .map((c) => (
                  <option key={c.id} value={c.id} className="dark:bg-[#221a2b]">
                    {c.name}
                  </option>
                ))}
            </select>
            <div
              className="flex flex-wrap gap-2"
              role="group"
              aria-label="Tipos de vínculo"
            >
              {relationshipTypes.map((type) => (
                <button
                  key={type}
                  type="button"
                  aria-pressed={relFormData.type === type}
                  onClick={() => setRelFormData({ ...relFormData, type })}
                  className="rounded-lg border border-[#4b1d3f]/20 px-2.5 py-1.5 font-semibold aria-pressed:bg-[#4b1d3f] aria-pressed:text-white dark:border-[#382b47] dark:aria-pressed:bg-pink-800"
                >
                  {type}
                </button>
              ))}
            </div>
            <input
              type="text"
              placeholder="Tipo de Ligação"
              aria-label="Tipo de Ligação"
              required
              maxLength={80}
              value={relFormData.type}
              onChange={(e) =>
                setRelFormData({ ...relFormData, type: e.target.value })
              }
              className="w-full p-2.5 bg-white dark:bg-[#221a2b] border border-stone-300 dark:border-[#382b47] rounded-xl"
            />
            <label className="block space-y-1 font-semibold">
              Nível do vínculo
              <select
                value={relFormData.level}
                onChange={(e) =>
                  setRelFormData({
                    ...relFormData,
                    level: Number(e.target.value),
                  })
                }
                className="block rounded-xl border border-stone-300 bg-white p-2.5 font-normal dark:border-[#382b47] dark:bg-[#221a2b]"
              >
                {Array.from({ length: 10 }, (_, index) => index + 1).map(
                  (level) => (
                    <option key={level} value={level}>
                      {level}/10
                    </option>
                  ),
                )}
              </select>
            </label>
            <textarea
              placeholder="Descrição"
              aria-label="Descrição"
              rows={2}
              value={relFormData.description}
              onChange={(e) =>
                setRelFormData({
                  ...relFormData,
                  description: e.target.value,
                })
              }
              className="w-full p-2.5 bg-white dark:bg-[#221a2b] border border-stone-300 dark:border-[#382b47] rounded-xl"
            />
            <div className="flex justify-end gap-2 pt-3 border-t border-[#4b1d3f]/20 dark:border-[#382b47]">
              <button
                type="button"
                disabled={isSavingRelationship}
                onClick={() => setIsRelModalOpen(false)}
                className="px-4 py-2 bg-stone-200 dark:bg-stone-800 rounded-xl font-semibold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isSavingRelationship}
                className="px-4 py-2 bg-[#4b1d3f] dark:bg-pink-800 text-white rounded-xl font-bold"
              >
                {isSavingRelationship ? "Salvando..." : "Guardar"}
              </button>
            </div>
          </form>
        </WorldDialog>
      )}
    </div>
  );
}
