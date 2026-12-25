import { afterEach, describe, expect, it, vi } from "vitest";
import { WORKOUT_DRAFT_KEY } from "@/lib/storage";
import { clearWorkoutDraft, readWorkoutDraft, writeWorkoutDraft, type DraftOf } from "@/lib/workout-draft";

const of: DraftOf = { owner: "ana", base: { name: "", exerciseIds: [] } };
const draft = { name: "Peito", exerciseIds: ["ex-supino-reto"] };

afterEach(() => {
  vi.restoreAllMocks();
  sessionStorage.clear();
});

describe("rascunho do treino", () => {
  it("volta só para o mesmo formulário, da mesma conta, sobre o mesmo treino salvo", () => {
    writeWorkoutDraft(of, draft);
    expect(readWorkoutDraft(of)).toEqual(draft);
    expect(readWorkoutDraft({ ...of, owner: "bia" })).toBeNull();
    expect(readWorkoutDraft({ ...of, workoutId: "w1" })).toBeNull();
    expect(readWorkoutDraft({ ...of, base: { name: "Push", exerciseIds: [] } })).toBeNull();
  });

  it("igual ao que está salvo, não guarda nada; limpar apaga", () => {
    writeWorkoutDraft(of, draft);
    writeWorkoutDraft(of, of.base);
    expect(sessionStorage.getItem(WORKOUT_DRAFT_KEY)).toBeNull();
    writeWorkoutDraft(of, draft);
    clearWorkoutDraft();
    expect(readWorkoutDraft(of)).toBeNull();
  });

  it("um valor estragado ou o armazenamento bloqueado não derrubam a tela", () => {
    for (const raw of ["{", "1", '{"of":1}']) {
      sessionStorage.setItem(WORKOUT_DRAFT_KEY, raw);
      expect(readWorkoutDraft(of)).toBeNull();
    }
    const blocked = () => {
      throw new Error("bloqueado");
    };
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(blocked);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(blocked);
    vi.spyOn(Storage.prototype, "removeItem").mockImplementation(blocked);
    expect(() => writeWorkoutDraft(of, draft)).not.toThrow();
    expect(() => clearWorkoutDraft()).not.toThrow();
    expect(readWorkoutDraft(of)).toBeNull();
  });
});
