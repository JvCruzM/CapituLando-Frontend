import {
  test,
  expect,
  type Page,
  type APIRequestContext,
} from "@playwright/test";
import { textContrastIssues } from "../support/contrast";
import { readFile } from "node:fs/promises";
const api = "http://127.0.0.1:8081";
const password = "Password123!";
async function confirmation(request: APIRequestContext, email: string) {
  let token = "";
  await expect
    .poll(async () => {
      const messages: string[] = await (
        await request.get("http://127.0.0.1:1025")
      ).json();
      const raw =
        messages.filter((message) => message.includes(email)).at(-1) || "";
      const decoded = raw
        .replace(/=\r?\n/g, "")
        .replace(/=([0-9A-F]{2})/g, (_, hex) =>
          String.fromCharCode(parseInt(hex, 16)),
        );
      token = decoded.match(/token=([A-Za-z0-9_-]+)/)?.[1] || "";
      return token;
    })
    .not.toBe("");
  return token;
}
async function account(request: APIRequestContext) {
  const name = `writer-${crypto.randomUUID()}`;
  const email = `${name}@example.com`;
  expect(
    (
      await request.post(`${api}/auth/register`, {
        data: { username: name, email, password },
      })
    ).status(),
  ).toBe(202);
  const token = await confirmation(request, email);
  expect(
    (await request.post(`${api}/auth/verify-email`, { data: { token } })).ok(),
  ).toBeTruthy();
  return email;
}
async function login(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("E-mail", { exact: true }).fill(email);
  await page.getByLabel("Senha", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page.getByText("Boas-vindas,", { exact: false })).toBeVisible();
}
test("cadastro, confirmação, escrita, recuperação, metas, preferências e backup", async ({
  page,
  request,
}) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const name = `writer-${crypto.randomUUID()}`,
    email = `${name}@example.com`;
  await page.goto("/cadastro");
  await page.getByLabel("Nome de usuário").fill(name);
  await page.getByLabel("E-mail", { exact: true }).fill(email);
  await page.getByLabel("Senha", { exact: true }).fill(password);
  await page.getByLabel("Confirmar senha", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Criar conta", exact: true }).click();
  await expect(page.getByText(/Cadastro iniciado/)).toBeVisible();
  const token = await confirmation(request, email);
  await page.goto(`/confirmar-email?token=${token}`);
  await page
    .getByRole("button", { name: "Confirmar e-mail", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText("confirmado");
  await login(page, email);
  await page
    .getByRole("button", { name: "Espaço de Escrita", exact: true })
    .click();
  await page.locator("select").first().selectOption("new");
  await page.getByPlaceholder("Ex: Crónicas").fill("Livro de teste");
  await page.getByRole("button", { name: "Criar", exact: true }).click();
  await expect(
    page.getByRole("dialog", { name: "Criar Novo Livro" }),
  ).toHaveCount(0);
  const editor = page.locator("[contenteditable=true]");
  await editor.fill("Texto de recuperação");
  await page
    .getByRole("button", { name: "Metas & Desafios", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Espaço de Escrita", exact: true })
    .click();
  await expect(editor).toContainText("Texto de recuperação");
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Atualizado!", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Metas & Desafios", exact: true })
    .click();
  await page.getByRole("button", { name: "Nova Meta", exact: true }).click();
  await page
    .getByPlaceholder("Ex: Escrever o Primeiro Capítulo")
    .fill("Meta persistida");
  const units = page.getByRole("combobox", { name: "Unidade", exact: true });
  await expect(units.locator("option")).toHaveText([
    "Palavras",
    "Caracteres",
    "Capítulos",
    "Páginas",
    "Cenas",
    "Minutos",
    "Horas",
    "Itens",
  ]);
  await units.selectOption("cenas");
  await page.getByLabel("Progresso atual").fill("2");
  await page.getByLabel("Objetivo", { exact: true }).fill("5");
  await page
    .getByLabel("História vinculada à meta")
    .selectOption({ label: "Livro de teste" });
  await page.getByRole("button", { name: "Salvar Meta", exact: true }).click();
  await expect(page.getByText(/2 \/ 5 cenas/)).toBeVisible();
  await page.getByRole("button", { name: "Concluir Meta persistida" }).click();
  await expect(page.getByText(/5 \/ 5 cenas/)).toBeVisible();
  await page.getByRole("button", { name: "Reabrir Meta persistida" }).click();
  await expect(page.getByText(/4 \/ 5 cenas/)).toBeVisible();
  await expect(
    page.getByText("Dados sincronizados", { exact: true }),
  ).toHaveText("Dados sincronizados");
  await page.reload();
  await page
    .getByRole("button", { name: "Metas & Desafios", exact: true })
    .click();
  await expect(
    page.getByText("Meta persistida", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Configurações", exact: true })
    .click();
  await page
    .getByRole("combobox", { name: "Tema", exact: true })
    .selectOption("dark");
  await page
    .getByRole("button", { name: "Salvar configurações", exact: true })
    .click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Exportar backup completo" }).click();
  const download = await downloadPromise;
  const stream = await download.createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream!) chunks.push(chunk);
  const backup = JSON.parse(Buffer.concat(chunks).toString());
  expect(backup.records.Story).toHaveLength(1);
  expect(backup.records.Chapter).toHaveLength(1);
  expect(backup.records.Goal).toEqual([
    expect.objectContaining({
      title: "Meta persistida",
      unit: "cenas",
      story: { id: backup.records.Story[0].id },
    }),
  ]);
  await page.screenshot({
    path: "test-results/workspace-dark.png",
    fullPage: true,
  });
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByLabel("Restaurar backup", { exact: true }).setInputFiles({
    name: "backup.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(backup)),
  });
  await expect(page.getByText("Boas-vindas,", { exact: false })).toBeVisible();
  await page
    .getByRole("button", { name: "Projetos / Livros", exact: true })
    .click();
  await expect(page.getByText("Livro de teste", { exact: true })).toBeVisible();
  await page
    .getByRole("button", { name: "Metas & Desafios", exact: true })
    .click();
  await expect(
    page.getByText("Meta persistida", { exact: true }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});
test("trocar de conta isola dados e não herda armazenamento antigo", async ({
  page,
  request,
}) => {
  const first = await account(request);
  const second = await account(request);
  await login(page, first);
  await page
    .getByRole("button", { name: "Metas & Desafios", exact: true })
    .click();
  await page.getByRole("button", { name: "Nova Meta", exact: true }).click();
  await page
    .getByPlaceholder("Ex: Escrever o Primeiro Capítulo")
    .fill("Segredo da primeira conta");
  await page.getByRole("button", { name: "Salvar Meta", exact: true }).click();
  await expect(
    page.getByText("Dados sincronizados", { exact: true }),
  ).toHaveText("Dados sincronizados");
  await page
    .getByRole("button", { name: "Sair / Trocar de Conta", exact: true })
    .click();
  await login(page, second);
  await page
    .getByRole("button", { name: "Metas & Desafios", exact: true })
    .click();
  await expect(
    page.getByText("Segredo da primeira conta", { exact: true }),
  ).toHaveCount(0);
});

test("ideias, universo, timeline, perfil e relacionamentos persistem após recarregar", async ({
  page,
  request,
}) => {
  const email = await account(request);
  const auth = await (
    await request.post(`${api}/auth/login`, { data: { email, password } })
  ).json();
  const headers = { Authorization: `Bearer ${auth.accessToken}` };
  const story = await (
    await request.post(`${api}/stories`, {
      headers,
      data: { title: "Universo integrado" },
    })
  ).json();
  await login(page, email);
  await page
    .getByRole("button", { name: "Bloco de Ideias", exact: true })
    .click();
  await expect(page.locator("main select").first()).toHaveValue(story.id);
  await page.getByRole("button", { name: "Nova Ideia", exact: true }).click();
  await page
    .getByPlaceholder("Escreva o seu pensamento...")
    .fill("Uma ideia persistida");
  await page
    .getByRole("button", { name: "Guardar Ideia", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Personalidade", exact: true })
    .click();
  await page.getByRole("button", { name: "Salvar no Bloco" }).click();
  await page
    .getByLabel("Filtrar ideias por categoria")
    .selectOption("Personagens");
  await expect(page.getByText(/Sugestão de Personalidade:/)).toBeVisible();
  await expect(
    page.getByText("Uma ideia persistida", { exact: false }),
  ).toHaveCount(0);
  await expect(
    page.getByText("Dados sincronizados", { exact: true }),
  ).toHaveText("Dados sincronizados");
  await page
    .getByRole("button", { name: "Universo / Mundo", exact: true })
    .click();
  await expect(page.locator("main select").first()).toHaveValue(story.id);
  await page
    .getByRole("button", { name: "Nova anotação", exact: true })
    .click();
  const noteCategory = page.getByLabel("Categoria", { exact: true });
  const region = page.getByLabel("Região", { exact: true });
  await expect(region).toBeVisible();
  await noteCategory.selectOption("Regra de Magia");
  await expect(region).toHaveCount(0);
  await noteCategory.selectOption("Organização");
  await expect(region).toHaveCount(0);
  await noteCategory.selectOption("Lore / História");
  await expect(region).toHaveCount(0);
  await noteCategory.selectOption("Local");
  await region.fill("Porto antigo");
  await page.getByLabel("Nome", { exact: true }).fill("Cidade persistida");
  await page.locator("form textarea").fill("A cidade da história");
  await page.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(
    page.getByText("Dados sincronizados", { exact: true }),
  ).toHaveText("Dados sincronizados");
  await page
    .getByRole("button", { name: "Timeline / Cronologia", exact: true })
    .click();
  await expect(page.locator("main select").first()).toHaveValue(story.id);
  await page.getByRole("button", { name: "Novo Evento", exact: true }).click();
  await page
    .getByLabel("Título do Evento", { exact: true })
    .fill("Evento persistido");
  await page.getByLabel("Local", { exact: true }).fill("Porto antigo");
  await page.getByLabel("Posição na sequência").fill("12");
  await page
    .getByPlaceholder("Escreva os detalhes do acontecimento...")
    .fill("Detalhes do encontro");
  await page
    .getByRole("button", { name: "Salvar Evento", exact: true })
    .click();
  await expect(
    page.getByText("Dados sincronizados", { exact: true }),
  ).toHaveText("Dados sincronizados");
  await page
    .getByRole("button", { name: "Perfil do Autor", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Editar Perfil", exact: true })
    .click();
  await page
    .getByLabel("Nome Completo / Autor", { exact: true })
    .fill("Autora Persistida");
  await page
    .getByRole("button", { name: "Salvar Perfil", exact: true })
    .click();
  await expect(
    page.getByText("Dados sincronizados", { exact: true }),
  ).toHaveText("Dados sincronizados");
  await page.getByRole("button", { name: "Personagens", exact: true }).click();
  await expect(page.locator("main select").first()).toHaveValue(story.id);
  const likes =
    "Mapas antigos, trilhas de montanha, histórias de marinheiros, feiras ao ar livre e passeios no cais ao nascer do sol";
  const motto =
    "Toda história merece ser lembrada, mesmo quando já passou muito tempo e os detalhes parecem pequenos demais para importar.";
  for (const name of ["Ana", "Bia"]) {
    await page
      .getByRole("button", { name: "Criar Ficha", exact: true })
      .click();
    await page.getByPlaceholder("Nome", { exact: true }).fill(name);
    if (name === "Ana") {
      await page
        .getByLabel("Motivação", { exact: true })
        .fill("Encontrar a irmã");
      await page
        .getByPlaceholder("Gosta (vírgulas)", { exact: true })
        .fill(likes);
      await page.getByPlaceholder("Frase / Lema", { exact: true }).fill(motto);
      await page.getByLabel("Notas do personagem").fill("Anotações da Ana");
      await expect(page.getByLabel("Bebidas", { exact: true })).toHaveCount(0);
      await page
        .getByLabel("URL da fotografia")
        .fill(
          "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j9Z0AAAAASUVORK5CYII=",
        );
    }
    await page.getByRole("button", { name: "Guardar", exact: true }).click();
    await expect(
      page.getByRole("heading", { name, exact: true }),
    ).toBeVisible();
  }
  await expect(page.getByText(likes, { exact: true })).toHaveCSS(
    "white-space",
    "normal",
  );
  await expect(page.locator("blockquote").filter({ hasText: motto })).toHaveCSS(
    "white-space",
    "pre-wrap",
  );
  await expect(page.getByText(/Anotações da Ana/)).toBeVisible();
  expect(
    (
      await request.post(`${api}/world/organizations`, {
        headers,
        data: { name: "Guarda do Porto", story: { id: story.id } },
      })
    ).ok(),
  ).toBeTruthy();
  await page.getByRole("button", { name: "Vínculos de Ana" }).click();
  await page
    .getByRole("button", { name: "Adicionar Relacionamento", exact: true })
    .click();
  await page
    .getByPlaceholder("Tipo de Ligação", { exact: true })
    .fill("Amigas");
  await expect(page.getByLabel("Personagem de origem")).toBeDisabled();
  await page.getByLabel("Nível do vínculo").selectOption("9");
  await page.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(page.getByText("Amigas", { exact: true })).toBeVisible();
  await expect(page.getByText("Nível 9/10")).toBeVisible();
  const relation = page.getByRole("article").filter({ hasText: "Nível 9/10" });
  const portraitBounds = await relation
    .getByRole("img", { name: "Ana" })
    .boundingBox();
  const editBounds = await relation
    .getByRole("button", { name: "Editar relacionamento Amigas" })
    .boundingBox();
  expect(portraitBounds!.width).toBeGreaterThanOrEqual(90);
  expect(editBounds!.y + editBounds!.height).toBeLessThan(portraitBounds!.y);
  await page.getByRole("button", { name: "Vincular organização" }).click();
  const membership = page.getByRole("dialog", { name: "Vincular organização" });
  await membership
    .getByLabel("Organização", { exact: true })
    .selectOption({ label: "Guarda do Porto" });
  await membership.getByLabel("Papel na organização").fill("Capitã");
  await membership.getByLabel("Data ou época de entrada").fill("Ano 12");
  await membership
    .getByRole("button", { name: "Salvar registro", exact: true })
    .click();
  await expect(
    page.getByText("Guarda do Porto", { exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByText("Boas-vindas, Autora Persistida!", { exact: true }),
  ).toBeVisible();
  for (const [section, text] of [
    ["Bloco de Ideias", "Uma ideia persistida"],
    ["Universo / Mundo", "Cidade persistida"],
    ["Timeline / Cronologia", "Evento persistido"],
    ["Personagens", "Amigas"],
  ]) {
    await page.getByRole("button", { name: section, exact: true }).click();
    if (section === "Personagens")
      await page.getByRole("button", { name: /^Relacionamentos/ }).click();
    await expect(
      page
        .locator("main")
        .getByText(text, { exact: section !== "Bloco de Ideias" }),
    ).toBeVisible();
  }
  await expect(page.getByText("Nível 9/10")).toBeVisible();
  await page.getByRole("button", { name: /^Fichas/ }).click();
  await expect(page.getByText(/Encontrar a irmã/)).toBeVisible();
  await page.getByRole("button", { name: "Vínculos de Bia" }).click();
  await expect(page.getByText("Amigas", { exact: true })).toBeVisible();
  await page
    .getByRole("button", { name: "Editar relacionamento Amigas" })
    .click();
  await expect(page.getByLabel("Personagem de destino")).toBeDisabled();
  await page.getByRole("button", { name: "Rival", exact: true }).click();
  await page.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(page.getByText("Rival", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: /^Relacionamentos/ }).click();
  await page
    .getByRole("button", { name: "Editar relacionamento Rival" })
    .click();
  await page.getByLabel("Personagem de origem").selectOption({ label: "Bia" });
  await expect(
    page.getByLabel("Personagem de destino").locator("option:checked"),
  ).toHaveText("Ana");
  await page.getByRole("button", { name: "Guardar", exact: true }).click();
  await page.getByRole("button", { name: /^Fichas/ }).click();
  await page.getByRole("button", { name: "Vínculos de Ana" }).click();
  await expect(
    page.getByText("Guarda do Porto", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText(/Capitã/)).toBeVisible();
  const backup = await (await request.get(`${api}/backup`, { headers })).json();
  expect(backup.records.Idea).toHaveLength(2);
  expect(backup.records.Idea).toContainEqual(
    expect.objectContaining({
      story: { id: story.id },
      category: "Personagens",
    }),
  );
  expect(backup.workspace.concepts.value).toHaveLength(1);
  expect(backup.workspace.events.value).toHaveLength(1);
  expect(backup.workspace.events.value[0]).toMatchObject({
    location: "Porto antigo",
    order: 12,
  });
  expect(backup.records.Character).toHaveLength(2);
  expect(backup.records.CharacterRelationship).toHaveLength(1);
});

test("cria livro com status mobile e recorta uma foto grande antes do envio", async ({
  page,
  request,
}) => {
  const email = await account(request);
  const auth = await (
    await request.post(api + "/auth/login", { data: { email, password } })
  ).json();
  const headers = { Authorization: "Bearer " + auth.accessToken };
  await login(page, email);
  await expect(
    page
      .getByRole("button", { name: "CapituLando — Painel Principal" })
      .locator("img"),
  ).toBeVisible();
  await expect(page.getByText(/Sessão Privada|Sessão Protegida/)).toHaveCount(
    0,
  );
  await page
    .getByRole("button", { name: "Projetos / Livros", exact: true })
    .click();
  await page.getByRole("button", { name: "Novo livro", exact: true }).click();
  const book = page.getByRole("dialog", { name: "Criar Novo Livro" });
  await book.getByLabel("Título", { exact: true }).fill("Livro com status");
  const status = book.getByRole("combobox", { name: "Status do livro" });
  await expect(status.locator("option")).toHaveText([
    "Rascunho",
    "Em andamento",
    "Concluída",
  ]);
  await status.selectOption("IN_PROGRESS");
  await book.getByRole("button", { name: "Criar", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Livro com status" }),
  ).toBeVisible();
  await expect(page.getByText("Em andamento", { exact: true })).toBeVisible();
  expect(
    await (await request.get(api + "/stories", { headers })).json(),
  ).toEqual([
    expect.objectContaining({
      title: "Livro com status",
      status: "IN_PROGRESS",
    }),
  ]);

  const png = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 1440;
    canvas.height = 1080;
    const context = canvas.getContext("2d")!;
    const pixels = context.createImageData(canvas.width, canvas.height);
    for (let offset = 0; offset < pixels.data.length; offset += 65536)
      crypto.getRandomValues(pixels.data.subarray(offset, offset + 65536));
    for (let offset = 3; offset < pixels.data.length; offset += 4)
      pixels.data[offset] = 255;
    context.putImageData(pixels, 0, 0);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  const buffer = Buffer.from(png, "base64");
  expect(buffer.length).toBeGreaterThan(1_500_000);
  await page
    .getByRole("button", { name: "Perfil do Autor", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Editar Perfil", exact: true })
    .click();
  await page.getByLabel("Arquivo de imagem", { exact: true }).setInputFiles({
    name: "foto-grande.png",
    mimeType: "image/png",
    buffer,
  });
  const crop = page.getByRole("dialog", { name: "Recortar imagem" });
  const preview = crop.getByRole("img", { name: "Prévia do recorte" });
  await expect(preview).toBeVisible();
  await expect(preview).toHaveAttribute("width", "480");
  await expect(preview).toHaveAttribute("height", "480");
  const zoom = crop.getByRole("button", { name: "Aumentar zoom" });
  await zoom.click();
  await zoom.click();
  await expect(crop.getByLabel("Ampliação")).toHaveText("150%");
  const previewData = () =>
    preview.evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL());
  const centered = await previewData();
  const bounds = (await preview.boundingBox())!;
  await page.mouse.move(
    bounds.x + bounds.width / 2,
    bounds.y + bounds.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(
    bounds.x + bounds.width * 0.75,
    bounds.y + bounds.height / 2,
    { steps: 5 },
  );
  await page.mouse.up();
  await expect.poll(previewData).not.toBe(centered);
  await crop.getByRole("button", { name: "Usar imagem" }).click();
  await expect(crop).toHaveCount(0);
  await expect(page.getByAltText("Prévia da imagem anexada")).toBeVisible();
  await page
    .getByRole("button", { name: "Salvar Perfil", exact: true })
    .click();
  await expect
    .poll(async () => {
      const workspace = await (
        await request.get(api + "/workspace", { headers })
      ).json();
      return workspace.profile.value.avatarUrl;
    })
    .toMatch(/^data:image\/(?:webp|jpeg);base64,/);
  const saved = (
    await (await request.get(api + "/workspace", { headers })).json()
  ).profile.value.avatarUrl;
  expect(saved.length).toBeLessThanOrEqual(300_000);
  const avatar = page
    .getByRole("button", { name: "Ver Perfil do Autor" })
    .getByRole("img");
  await expect(avatar).toHaveAttribute("src", saved);
  const avatarFrame = await avatar.locator("..").evaluate((element) => ({
    radius: Number.parseFloat(getComputedStyle(element).borderTopLeftRadius),
    width: element.clientWidth,
  }));
  expect(avatarFrame.radius).toBeGreaterThanOrEqual(avatarFrame.width / 2);
  await expect(page.getByText("Medalhas & Hábitos")).toHaveCount(0);
  const dimensions = await page.evaluate(async (url: string) => {
    const image = new Image();
    image.src = url;
    await image.decode();
    return { width: image.naturalWidth, height: image.naturalHeight };
  }, saved);
  expect(dimensions.width).toBe(dimensions.height);
  expect(dimensions.width).toBeLessThan(1080);
});

test("editar capítulo mantém formatação e publicar atualiza o progresso", async ({
  page,
  request,
}, testInfo) => {
  const email = await account(request);
  const auth = await (
    await request.post(`${api}/auth/login`, { data: { email, password } })
  ).json();
  const headers = { Authorization: `Bearer ${auth.accessToken}` };
  const story = await (
    await request.post(`${api}/stories`, {
      headers,
      data: {
        title: "Livro formatado",
        coverImage:
          "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j9Z0AAAAASUVORK5CYII=",
      },
    })
  ).json();
  const chapter = await (
    await request.post(`${api}/stories/${story.id}/chapters`, {
      headers,
      data: {
        title: "Formatado",
        content:
          "<p><b>Texto forte</b></p><h2>Próxima seção</h2><ul><li><i>Item em itálico</i></li></ul><blockquote>Citação do capítulo</blockquote><p>Outro parágrafo</p>",
        status: "IN_REVIEW",
      },
    })
  ).json();
  expect(
    (
      await request.post(`${api}/stories`, {
        headers,
        data: { title: "Outro livro" },
      })
    ).ok(),
  ).toBeTruthy();
  await login(page, email);
  await page
    .getByRole("button", { name: "Escrever em Livro formatado", exact: true })
    .click();
  await expect(
    page.getByRole("combobox", { name: "Livro", exact: true }),
  ).toHaveValue(story.id);
  await page
    .getByRole("button", { name: "Painel Principal", exact: true })
    .click();
  await page
    .getByRole("button", {
      name: "Ver capítulos de Livro formatado",
      exact: true,
    })
    .click();
  await expect(
    page.getByRole("heading", { name: "Outro livro", exact: true }),
  ).toHaveCount(0);
  const cover = page.getByRole("img", { name: "Capa de Livro formatado" });
  await expect(cover).toBeVisible();
  expect((await cover.boundingBox())!.width).toBeGreaterThanOrEqual(96);
  await page
    .getByRole("button", { name: "Ler Formatado", exact: true })
    .click();
  await expect(page.locator("main b")).toHaveText("Texto forte");
  await page.getByRole("button", { name: "Editar", exact: true }).click();
  await expect(page.locator("[contenteditable=true] b")).toHaveText(
    "Texto forte",
  );
  await expect(
    page.getByRole("combobox", { name: "Livro", exact: true }),
  ).toHaveValue(story.id);
  await expect(
    page.getByRole("combobox", { name: "Capítulo ou rascunho" }),
  ).toHaveValue(chapter.id);
  await expect(
    page.getByRole("combobox", { name: "Status do capítulo" }),
  ).toHaveValue("IN_REVIEW");
  const typography = page.getByRole("button", { name: "Tipografia" });
  await typography.click();
  await expect(page.getByRole("button", { name: "Padrão ABNT" })).toHaveCount(
    0,
  );
  const font = page.getByRole("button", { name: "Georgia", exact: true });
  await font.click();
  await expect(font).toHaveAttribute("aria-pressed", "true");
  const spacing = page.getByRole("button", { name: "Amplo", exact: true });
  await spacing.click();
  await expect(spacing).toHaveAttribute("aria-pressed", "true");
  await typography.click();
  await page.getByRole("button", { name: "Modo Foco", exact: true }).click();
  const focus = page.getByRole("dialog", { name: "Modo Foco" });
  await expect(
    focus.getByRole("button", { name: "Sair do Foco" }),
  ).toBeFocused();
  await expect(
    focus.getByRole("combobox", { name: "Livro", exact: true }),
  ).toHaveCount(0);
  expect((await focus.boundingBox())?.y).toBe(0);
  const focusEditor = focus.locator("[contenteditable=true]");
  expect((await focusEditor.boundingBox())!.width).toBeLessThan(900);
  await expect(focusEditor.locator("b")).toHaveText("Texto forte");
  const desktopViewport = page.viewportSize()!;
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await focus.evaluate((element) => element.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.screenshot({ path: testInfo.outputPath("modo-foco-mobile.png") });
  await page.setViewportSize(desktopViewport);
  await page.getByPlaceholder("Título...").fill("Formatado revisto");
  await page.keyboard.press("Escape");
  await expect(focus).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Modo Foco", exact: true }),
  ).toBeFocused();
  await expect(page.getByPlaceholder("Título...")).toHaveValue(
    "Formatado revisto",
  );
  const saveStatus = page
    .getByRole("status")
    .filter({ hasText: "Alterações pendentes" });
  const editor = page.locator("[contenteditable=true]");
  await page.setViewportSize({ width: 1720, height: 940 });
  expect((await editor.boundingBox())!.width).toBeLessThanOrEqual(820);
  await page.screenshot({ path: testInfo.outputPath("escrita-desktop.png") });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(saveStatus).toBeVisible();
  await expect(saveStatus).toHaveCSS("white-space", "nowrap");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.setViewportSize(desktopViewport);
  await page
    .getByRole("combobox", { name: "Status do capítulo", exact: true })
    .selectOption("PUBLISHED");
  await page.getByRole("button", { name: "Atualizar", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Atualizado!", exact: true }),
  ).toBeVisible();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Baixar PDF" }).click(),
  ]);
  expect(download.suggestedFilename()).toBe("Formatado revisto.pdf");
  const pdfPath = testInfo.outputPath("capitulo.pdf");
  await download.saveAs(pdfPath);
  expect((await readFile(pdfPath)).subarray(0, 5).toString()).toBe("%PDF-");
  const saved = await (
    await request.get(`${api}/stories/${story.id}/chapters/${chapter.id}`, {
      headers,
    })
  ).json();
  expect(saved.content).toContain("<b>Texto forte</b>");
  expect(saved.status).toBe("PUBLISHED");
  expect(
    (
      await (
        await request.get(`${api}/stories/${story.id}`, { headers })
      ).json()
    ).progressPercentage,
  ).toBe(100);
});

test("conflito entre sessões preserva a recuperação até a escolha do usuário", async ({
  page,
  request,
}) => {
  const email = await account(request);
  const auth = await (
    await request.post(`${api}/auth/login`, { data: { email, password } })
  ).json();
  const headers = { Authorization: `Bearer ${auth.accessToken}` };
  await login(page, email);
  expect(
    (
      await request.put(`${api}/workspace/goals`, {
        headers,
        data: { revision: 0, value: [] },
      })
    ).ok(),
  ).toBeTruthy();
  await page
    .getByRole("button", { name: "Metas & Desafios", exact: true })
    .click();
  await page.getByRole("button", { name: "Nova Meta", exact: true }).click();
  await page
    .getByPlaceholder("Ex: Escrever o Primeiro Capítulo")
    .fill("Alteração em conflito");
  await page.getByRole("button", { name: "Salvar Meta", exact: true }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "outra sessão" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      (id) =>
        JSON.parse(localStorage.getItem(`capitulando:${id}:outbox`) || "{}")
          .goals.value[0].title,
      auth.user.id,
    ),
  ).toBe("Alteração em conflito");
  page.once("dialog", (dialog) => dialog.accept());
  await page
    .getByRole("button", { name: "Usar dados do servidor", exact: true })
    .click();
  await expect(
    page.getByText("Alteração em conflito", { exact: true }),
  ).toHaveCount(0);
});

test("backup inclui texto ainda não salvo como capítulo", async ({
  page,
  request,
}) => {
  const email = await account(request);
  const auth = await (
    await request.post(`${api}/auth/login`, { data: { email, password } })
  ).json();
  await request.post(`${api}/stories`, {
    headers: { Authorization: `Bearer ${auth.accessToken}` },
    data: { title: "Livro com recuperação" },
  });
  await login(page, email);
  await page
    .getByRole("button", { name: "Espaço de Escrita", exact: true })
    .click();
  await page
    .locator("[contenteditable=true]")
    .fill("Texto que ainda não virou capítulo");
  await page
    .getByRole("button", { name: "Configurações", exact: true })
    .click();
  const event = page.waitForEvent("download");
  await page.getByRole("button", { name: "Exportar backup completo" }).click();
  const stream = await (await event).createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream!) chunks.push(chunk);
  const backup = JSON.parse(Buffer.concat(chunks).toString());
  expect(backup.records.Chapter).toHaveLength(0);
  expect(backup.workspace.writing.value.content).toContain(
    "Texto que ainda não virou capítulo",
  );
});

test("login padronizado, contagens independentes e enquadramento dos personagens", async ({
  page,
  request,
}) => {
  const email = await account(request);
  await page.goto("/login");
  await expect(page.getByRole("button", { name: /Reenviar/ })).toHaveCount(0);
  const eye = page.getByRole("button", { name: "Mostrar senha", exact: true });
  await expect(eye.locator("svg")).toHaveCount(1);
  await eye.click();
  await expect(page.getByLabel("Senha", { exact: true })).toHaveAttribute(
    "type",
    "text",
  );
  await page
    .getByRole("button", { name: "Ocultar senha", exact: true })
    .click();
  await expect(page.getByLabel("Senha", { exact: true })).toHaveAttribute(
    "type",
    "password",
  );
  const auth = await (
    await request.post(`${api}/auth/login`, { data: { email, password } })
  ).json();
  const headers = { Authorization: `Bearer ${auth.accessToken}` };
  const stories = [];
  for (const [title, status] of [
    ["Só capítulos", "IN_REVIEW"],
    ["Só rascunhos", "DRAFT"],
    ["Livro vazio", ""],
  ]) {
    const response = await request.post(`${api}/stories`, {
      headers,
      data: { title },
    });
    expect(response.ok()).toBeTruthy();
    const story = await response.json();
    stories.push(story);
    if (status)
      expect(
        (
          await request.post(`${api}/stories/${story.id}/chapters`, {
            headers,
            data: { title: `Texto ${title}`, content: "Conteúdo", status },
          })
        ).ok(),
      ).toBeTruthy();
  }
  const portraits = [];
  const image =
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=";
  for (const [name, imageFit, imagePosition] of [
    ["Ana retrato", "contain", "top"],
    ["Bia retrato", "cover", "bottom"],
  ]) {
    const response = await request.post(`${api}/characters`, {
      headers,
      data: {
        story: { id: stories[0].id },
        name,
        characterImage: image,
        imageFit,
        imagePosition,
      },
    });
    expect(response.ok()).toBeTruthy();
    portraits.push(await response.json());
  }
  expect(
    (
      await request.post(
        `${api}/stories/${stories[0].id}/character-relationships`,
        {
          headers,
          data: {
            sourceCharacterId: portraits[0].id,
            targetCharacterId: portraits[1].id,
            type: "Amizade",
            description: "Retratos padronizados",
            level: 1,
          },
        },
      )
    ).ok(),
  ).toBeTruthy();
  await login(page, email);
  await expect(page.locator('[role="status"].sr-only')).toHaveClass("sr-only");
  expect(
    await page
      .locator('[role="status"].sr-only')
      .evaluate((el) => el.getBoundingClientRect().height),
  ).toBeLessThanOrEqual(1);
  await page
    .getByRole("button", { name: "Projetos / Livros", exact: true })
    .click();
  for (const [title, chapters, drafts] of [
    ["Só capítulos", 1, 0],
    ["Só rascunhos", 0, 1],
    ["Livro vazio", 0, 0],
  ]) {
    const card = page
      .getByRole("heading", { name: String(title), exact: true })
      .locator("../../..");
    await expect(
      card.getByRole("button", {
        name: `Capítulos (${chapters})`,
        exact: true,
      }),
    ).toBeVisible();
    await card
      .getByRole("button", { name: `Rascunhos (${drafts})`, exact: true })
      .click();
    await expect(
      card.getByRole("button", {
        name: `Capítulos (${chapters})`,
        exact: true,
      }),
    ).toBeVisible();
    await expect(
      card.getByRole("button", { name: `Rascunhos (${drafts})`, exact: true }),
    ).toBeVisible();
  }
  await page.getByRole("button", { name: "Personagens", exact: true }).click();
  await page.locator("main select").first().selectOption(stories[0].id);
  for (const [name, fit, position] of [
    ["Ana retrato", "contain", "50% 0%"],
    ["Bia retrato", "cover", "50% 100%"],
  ]) {
    await expect(page.getByRole("img", { name, exact: true })).toHaveCSS(
      "object-fit",
      fit,
    );
    await expect(page.getByRole("img", { name, exact: true })).toHaveCSS(
      "object-position",
      position,
    );
  }
  await page.getByRole("button", { name: /^Relacionamentos/ }).click();
  for (const [name, fit, position] of [
    ["Ana retrato", "contain", "50% 0%"],
    ["Bia retrato", "cover", "50% 100%"],
  ]) {
    const portrait = page.getByRole("img", { name, exact: true });
    await expect(portrait).toHaveCSS("object-fit", fit);
    await expect(portrait).toHaveCSS("object-position", position);
    await expect(portrait.locator("..")).toHaveCSS("aspect-ratio", "3 / 4");
  }
  await page.screenshot({
    path: "test-results/relationships-standardized.png",
    fullPage: true,
  });
  await page
    .getByRole("button", { name: "Configurações", exact: true })
    .click();
  await page.screenshot({
    path: "test-results/settings-light.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page
      .locator("main")
      .evaluate((el) => el.getBoundingClientRect().width),
  ).toBeGreaterThanOrEqual(380);
  await expect(
    page.getByRole("button", { name: "Abrir menu", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Abrir menu", exact: true }).click();
  await page
    .getByRole("button", { name: "Configurações", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Abrir menu", exact: true }),
  ).toBeVisible();
  await page.screenshot({
    path: "test-results/settings-mobile.png",
    fullPage: true,
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBeTruthy();
});

test("resposta atrasada não restaura revisão antiga ao salvar rascunho e trocar para capítulo", async ({
  page,
  request,
}) => {
  const email = await account(request);
  const auth = await (
    await request.post(`${api}/auth/login`, { data: { email, password } })
  ).json();
  const headers = { Authorization: `Bearer ${auth.accessToken}` };
  const story = await (
    await request.post(`${api}/stories`, {
      headers,
      data: { title: "Livro da sincronização" },
    })
  ).json();
  await login(page, email);
  await page
    .getByRole("button", { name: "Espaço de Escrita", exact: true })
    .click();
  await expect(page.locator("main select").first()).toHaveValue(story.id);
  let release!: () => void;
  let captured!: () => void;
  let delivered!: () => void;
  const delivery = new Promise<void>((resolve) => {
    delivered = resolve;
  });
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  const ready = new Promise<void>((resolve) => {
    captured = resolve;
  });
  let intercept = true;
  await page.route(`${api}/workspace`, async (route) => {
    if (route.request().method() !== "GET" || !intercept) {
      await route.continue();
      return;
    }
    intercept = false;
    const response = await route.fetch();
    const body = await response.text();
    captured();
    await held;
    await route.fulfill({ response, body });
    delivered();
  });
  const conflicts: string[] = [];
  page.on("response", (response) => {
    if (response.status() === 409) conflicts.push(response.url());
  });
  await page.evaluate(() =>
    window.dispatchEvent(new Event("capitulando:data-changed")),
  );
  await ready;
  await page.getByRole("button", { name: "Rascunho", exact: true }).click();
  await page.locator("[contenteditable=true]").fill("Rascunho sem conflito");
  await expect
    .poll(
      async () =>
        (await (await request.get(`${api}/workspace`, { headers })).json())
          .writing.value.content,
    )
    .toContain("Rascunho sem conflito");
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Atualizado!", exact: true }),
  ).toBeVisible();
  await expect
    .poll(
      async () =>
        (await (await request.get(`${api}/workspace`, { headers })).json())
          .writing.value,
    )
    .toEqual({});
  release();
  await delivery;
  await page.unroute(`${api}/workspace`);
  await page.getByRole("button", { name: "Capítulo", exact: true }).click();
  await page.locator("[contenteditable=true]").fill("Capítulo após rascunho");
  await expect
    .poll(
      async () =>
        (await (await request.get(`${api}/workspace`, { headers })).json())
          .writing.value.content,
    )
    .toContain("Capítulo após rascunho");
  await expect(
    page
      .getByRole("alert")
      .filter({ hasText: /outra sessão|Não foi possível/ }),
  ).toHaveCount(0);
  expect(conflicts).toEqual([]);
});

test("conflito real permite manter a cópia local e voltar a sincronizar", async ({
  page,
  request,
}) => {
  const email = await account(request);
  const auth = await (
    await request.post(`${api}/auth/login`, { data: { email, password } })
  ).json();
  const headers = { Authorization: `Bearer ${auth.accessToken}` };
  await login(page, email);
  expect(
    (
      await request.put(`${api}/workspace/goals`, {
        headers,
        data: { revision: 0, value: [] },
      })
    ).ok(),
  ).toBeTruthy();
  await page
    .getByRole("button", { name: "Metas & Desafios", exact: true })
    .click();
  await page.getByRole("button", { name: "Nova Meta", exact: true }).click();
  await page
    .getByPlaceholder("Ex: Escrever o Primeiro Capítulo")
    .fill("Minha meta recuperada");
  await page.getByRole("button", { name: "Salvar Meta", exact: true }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "outra sessão" }),
  ).toBeVisible();
  page.once("dialog", (dialog) => dialog.accept());
  await page
    .getByRole("button", { name: "Manter minha cópia", exact: true })
    .click();
  await expect(
    page
      .getByRole("alert")
      .filter({ hasText: /outra sessão|Não foi possível/ }),
  ).toHaveCount(0);
  await expect
    .poll(
      async () =>
        (await (await request.get(`${api}/workspace`, { headers })).json())
          .goals.value[0]?.title,
    )
    .toBe("Minha meta recuperada");
  await page.reload();
  await page
    .getByRole("button", { name: "Metas & Desafios", exact: true })
    .click();
  await expect(
    page.getByText("Minha meta recuperada", { exact: true }),
  ).toBeVisible();
});

test("home pública apresenta o produto na raiz e funciona no celular", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "Toda história merece",
  );
  await page
    .getByRole("link", { name: "Conhecer o espaço", exact: true })
    .click();
  await expect(page).toHaveURL(/#recursos$/);
  await page
    .getByText("Preciso ter um livro começado?", { exact: true })
    .click();
  await expect(page.getByText(/Você pode começar por uma ideia/)).toBeVisible();
  expect(await textContrastIssues(page)).toEqual([]);
  await page.screenshot({
    path: "test-results/landing-desktop.png",
    fullPage: true,
  });
  await page
    .getByRole("combobox", { name: "Tema de aparência", exact: true })
    .selectOption("dark");
  await expect(page.locator("html")).toHaveClass(/dark/);
  expect(await textContrastIssues(page)).toEqual([]);
  await page.screenshot({
    path: "test-results/landing-dark.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBeTruthy();
  await page.screenshot({
    path: "test-results/landing-mobile.png",
    fullPage: true,
  });
  await page
    .getByRole("link", { name: "Começar minha história", exact: true })
    .click();
  await expect(page).toHaveURL(/\/cadastro$/);
  await page.goto("/");
  await page.getByRole("link", { name: "Entrar", exact: true }).click();
  await expect(page).toHaveURL(/\/login$/);
});

test("recuperação antiga e opções de seleção seguem o tema", async ({
  page,
  request,
}) => {
  const email = await account(request);
  const auth = await (
    await request.post(`${api}/auth/login`, { data: { email, password } })
  ).json();
  const headers = { Authorization: `Bearer ${auth.accessToken}` };
  const story = await (
    await request.post(`${api}/stories`, {
      headers,
      data: { title: "História para revisar" },
    })
  ).json();
  expect(
    (
      await request.post(`${api}/characters`, {
        headers,
        data: { story: { id: story.id }, name: "Clara", role: "Protagonista" },
      })
    ).ok(),
  ).toBeTruthy();
  expect(
    (
      await request.post(`${api}/stories/${story.id}/chapters`, {
        headers,
        data: {
          title: "Primeira página",
          content: "Texto de leitura",
          status: "IN_REVIEW",
        },
      })
    ).ok(),
  ).toBeTruthy();
  for (const [section, value] of [
    [
      "goals",
      [
        {
          id: "goal",
          title: "Escrever dez páginas",
          current: 1,
          target: 10,
          unit: "páginas",
          completed: false,
        },
      ],
    ],
    [
      "ideas",
      [
        {
          id: "idea",
          projectId: story.id,
          content: "Uma ideia para continuar",
          category: "Enredo",
          createdAt: new Date().toISOString(),
        },
      ],
    ],
    [
      "concepts",
      [
        {
          id: "place",
          projectId: story.id,
          title: "Cidade das histórias",
          description: "Uma cidade imaginária",
          category: "Local",
          notes: "Lembrar dos detalhes",
          region: "Norte",
        },
      ],
    ],
    [
      "events",
      [
        {
          id: "event",
          projectId: story.id,
          title: "A chegada",
          yearOrDate: "2026",
          description: "O primeiro encontro",
          characters: "Clara",
        },
      ],
    ],
  ])
    expect(
      (
        await request.put(`${api}/workspace/${section}`, {
          headers,
          data: { revision: 0, value },
        })
      ).ok(),
    ).toBeTruthy();
  await page.addInitScript(() =>
    localStorage.setItem("capitulando_goals", "[]"),
  );
  await login(page, email);
  await page.addStyleTag({
    content:
      "*, *::before, *::after { transition: none !important; animation: none !important; }",
  });
  for (const theme of ["light", "dark"]) {
    await page
      .getByRole("button", { name: "Configurações", exact: true })
      .click();
    await page
      .getByRole("combobox", { name: "Tema", exact: true })
      .selectOption(theme);
    await page
      .getByRole("button", { name: "Salvar configurações", exact: true })
      .click();
    await expect(
      page.getByText("Configurações salvas e sincronizadas.", { exact: true }),
    ).toBeVisible();
    const recovery = page
      .getByRole("heading", {
        name: "Recuperar dados da versão antiga",
        exact: true,
      })
      .locator("..");
    await expect(recovery).toHaveClass(/rounded-3xl/);
    await page.screenshot({
      path: `test-results/settings-recovery-${theme}.png`,
      fullPage: true,
    });
    for (const section of [
      "Painel Principal",
      "Projetos / Livros",
      "Personagens",
      "Timeline / Cronologia",
      "Universo / Mundo",
      "Espaço de Escrita",
      "Metas & Desafios",
      "Bloco de Ideias",
      "Perfil do Autor",
      "Configurações",
    ]) {
      await page.getByRole("button", { name: section, exact: true }).click();
      expect
        .soft(await textContrastIssues(page), `${theme}: ${section}`)
        .toEqual([]);
      if (section === "Projetos / Livros") {
        await page
          .getByRole("button", {
            name: "Editar História para revisar",
            exact: true,
          })
          .click();
        expect
          .soft(await textContrastIssues(page), `${theme}: editar livro`)
          .toEqual([]);
        await expect(
          page.getByRole("combobox", { name: "Status do livro", exact: true }),
        ).toHaveCSS(
          "background-color",
          theme === "dark" ? "rgb(34, 26, 43)" : "rgb(255, 253, 249)",
        );
        await page
          .getByRole("button", { name: "Cancelar", exact: true })
          .click();
      }
      if (section === "Personagens") {
        await page
          .getByRole("button", { name: "Criar Ficha", exact: true })
          .click();
        expect
          .soft(await textContrastIssues(page), `${theme}: criar ficha`)
          .toEqual([]);
        await page
          .getByRole("button", { name: "Cancelar", exact: true })
          .click();
      }
      const colors = await page
        .locator("main select, main select option")
        .evaluateAll((elements) =>
          elements.map((element) => ({
            color: getComputedStyle(element).color,
            background: getComputedStyle(element).backgroundColor,
          })),
        );
      for (const color of colors) {
        expect(color.color).toBe(
          theme === "dark" ? "rgb(245, 237, 243)" : "rgb(60, 38, 57)",
        );
        expect(color.background).toBe(
          theme === "dark" ? "rgb(34, 26, 43)" : "rgb(255, 253, 249)",
        );
      }
    }
  }
});

test("logo, favicon e temas das páginas públicas persistem durante a navegação", async ({
  page,
  request,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (
      message.type() === "error" &&
      /hydrat|didn.t match/i.test(message.text())
    )
      errors.push(message.text());
  });
  await page.goto("/");
  const logo = page.locator("header img").first();
  await expect(logo).toHaveAttribute("src", /capitulando-logo/);
  await expect
    .poll(() =>
      logo.evaluate((element) => (element as HTMLImageElement).naturalWidth),
    )
    .toBeGreaterThan(0);
  const icon = page.locator('link[rel="icon"]').first();
  await expect(icon).toHaveAttribute("href", /\/favicon\.ico/);
  const iconResponse = await request.get((await icon.getAttribute("href"))!);
  expect(iconResponse.ok()).toBeTruthy();
  expect((await iconResponse.body()).subarray(0, 4)).toEqual(
    Buffer.from([0, 0, 1, 0]),
  );
  const theme = page.getByRole("combobox", {
    name: "Tema de aparência",
    exact: true,
  });
  await theme.selectOption("dark");
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.getByRole("link", { name: "Entrar", exact: true }).click();
  await expect(theme).toHaveValue("dark");
  for (const route of [
    "/",
    "/login",
    "/cadastro",
    "/recuperar-senha",
    "/confirmar-email",
    "/redefinir-senha",
  ]) {
    await page.goto(route);
    await expect(theme).toHaveValue("dark");
    for (const mode of ["light", "dark"]) {
      await theme.selectOption(mode);
      await expect(page.locator("html")).toHaveClass(
        mode === "dark" ? /dark/ : /^$/,
      );
      expect(await textContrastIssues(page), `${route}: ${mode}`).toEqual([]);
      if (route === "/")
        await expect(page.locator("main").locator("..")).toHaveCSS(
          "background-color",
          mode === "dark" ? "rgb(18, 14, 23)" : "rgb(243, 204, 222)",
        );
    }
    await page.reload();
    await expect(theme).toHaveValue("dark");
    await expect(page.locator("html")).toHaveClass(/dark/);
  }
  await page.goto("/login");
  await page.screenshot({
    path: "test-results/login-branded-dark.png",
    fullPage: true,
  });
  await theme.selectOption("light");
  await page.screenshot({
    path: "test-results/login-branded-light.png",
    fullPage: true,
  });
  await page.emulateMedia({ colorScheme: "dark" });
  await theme.selectOption("system");
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.emulateMedia({ colorScheme: "light" });
  await expect(page.locator("html")).not.toHaveClass(/dark/);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(logo).toBeVisible();
  await expect(theme).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
  await page.screenshot({
    path: "test-results/landing-branded-mobile.png",
    fullPage: true,
  });
  expect(errors).toEqual([]);
});

test("tema público respeita a preferência da conta ao entrar e mantém a escolha ao sair", async ({
  page,
  request,
}) => {
  const email = await account(request);
  const auth = await (
    await request.post(`${api}/auth/login`, { data: { email, password } })
  ).json();
  expect(
    (
      await request.put(`${api}/workspace/settings`, {
        headers: { Authorization: `Bearer ${auth.accessToken}` },
        data: { revision: 0, value: { themeMode: "dark" } },
      })
    ).ok(),
  ).toBeTruthy();
  await page.goto("/login");
  await page
    .getByRole("combobox", { name: "Tema de aparência", exact: true })
    .selectOption("light");
  await login(page, email);
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page
    .getByRole("button", { name: "Configurações", exact: true })
    .click();
  await page
    .getByRole("combobox", { name: "Tema", exact: true })
    .selectOption("light");
  await page
    .getByRole("button", { name: "Salvar configurações", exact: true })
    .click();
  await expect(page.locator("html")).not.toHaveClass(/dark/);
  await expect(
    page.getByText("Configurações salvas e sincronizadas.", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Sair / Trocar de Conta", exact: true })
    .click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(
    page.getByRole("combobox", { name: "Tema de aparência", exact: true }),
  ).toHaveValue("light");
  await page
    .getByRole("combobox", { name: "Tema de aparência", exact: true })
    .selectOption("dark");
  await login(page, email);
  await expect(page.locator("html")).not.toHaveClass(/dark/);
});

test("enciclopédia do mundo integra cadastros, vínculos, timeline, backup e isolamento", async ({
  page,
  request,
}) => {
  test.setTimeout(180_000);
  page.setDefaultTimeout(15_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const portrait = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 80;
    canvas.height = 240;
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#693884";
    context.fillRect(0, 0, 80, 240);
    return canvas.toDataURL();
  });
  const email = await account(request);
  const auth = await (
    await request.post(`${api}/auth/login`, { data: { email, password } })
  ).json();
  const headers = { Authorization: `Bearer ${auth.accessToken}` };
  const story = await (
    await request.post(`${api}/stories`, {
      headers,
      data: { title: "Mundo de Aurora" },
    })
  ).json();
  const otherStory = await (
    await request.post(`${api}/stories`, {
      headers,
      data: { title: "Outro universo" },
    })
  ).json();
  const chapter = await (
    await request.post(`${api}/stories/${story.id}/chapters`, {
      headers,
      data: { title: "A primeira viagem", status: "IN_REVIEW" },
    })
  ).json();
  expect(
    (
      await request.post(`${api}/races`, {
        headers,
        data: { name: "Raça de outro livro", story: { id: otherStory.id } },
      })
    ).ok(),
  ).toBeTruthy();
  expect(
    (
      await request.put(`${api}/workspace/concepts`, {
        headers,
        data: {
          revision: 0,
          value: [
            {
              id: "old-note",
              projectId: story.id,
              title: "Nota antiga",
              category: "Lore / História",
              description: "Continua disponível",
              imageUrl: portrait,
            },
          ],
        },
      })
    ).ok(),
  ).toBeTruthy();
  await login(page, email);
  async function universe(tab: string) {
    await page
      .getByRole("button", { name: "Universo / Mundo", exact: true })
      .click();
    await page
      .getByRole("combobox", { name: "Livro do universo", exact: true })
      .selectOption({ label: "Mundo de Aurora" });
    await page.getByRole("tab", { name: tab, exact: true }).click();
  }
  async function create(
    action: string,
    fields: Record<string, string>,
    selections: Record<string, string> = {},
  ) {
    await expect(
      page.getByRole("button", { name: action, exact: true }),
    ).toBeEnabled();
    await page.getByRole("button", { name: action, exact: true }).click();
    const modal = page.getByRole("dialog", { name: action, exact: true });
    for (const [label, value] of Object.entries(fields))
      await modal.getByLabel(label).fill(value);
    for (const [label, value] of Object.entries(selections))
      await modal.getByLabel(label).selectOption({ label: value });
    await modal
      .getByRole("button", { name: "Salvar registro", exact: true })
      .click();
    await expect(modal).not.toBeVisible();
  }
  await universe("Anotações");
  await expect(
    page.getByRole("heading", { name: "Nota antiga", exact: true }),
  ).toBeVisible();
  const noteImage = page.getByRole("img", { name: "Nota antiga", exact: true });
  await expect(noteImage).toHaveCSS("object-fit", "contain");
  await expect(noteImage).toHaveJSProperty("naturalHeight", 240);
  await universe("Raças");
  await create("Nova raça", {
    Nome: "Elfos de Aurora",
    Descrição: "Habitantes da floresta",
    Cultura: "Tradição oral",
    Habitat: "Florestas",
    "URL da imagem": portrait,
  });
  await expect(
    page.getByRole("heading", { name: "Elfos de Aurora", exact: true }),
  ).toBeVisible();
  const raceImage = page.getByRole("img", {
    name: "Elfos de Aurora",
    exact: true,
  });
  await expect(raceImage).toHaveCSS("object-fit", "contain");
  await expect(raceImage).toHaveJSProperty("naturalHeight", 240);
  await page
    .getByRole("button", {
      name: "Ver detalhes de Elfos de Aurora",
      exact: true,
    })
    .click();
  const raceDetails = page.getByRole("dialog", { name: "Elfos de Aurora" });
  await expect(
    raceDetails.getByRole("img", { name: "Elfos de Aurora" }),
  ).toHaveCSS("object-fit", "contain");
  await raceDetails
    .getByRole("button", { name: "Fechar", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Editar Elfos de Aurora", exact: true })
    .click();
  await page
    .getByRole("dialog", { name: "Editar raça", exact: true })
    .getByLabel("Cultura")
    .fill("Tradição oral e música");
  await page
    .getByRole("button", { name: "Salvar registro", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("button", { name: "Personagens", exact: true }).click();
  await page.locator("main select").first().selectOption(story.id);
  await page.getByRole("button", { name: "Criar Ficha", exact: true }).click();
  await page.getByPlaceholder("Nome", { exact: true }).fill("Clara");
  await expect(
    page
      .getByLabel("Raça")
      .locator("option", { hasText: "Raça de outro livro" }),
  ).toHaveCount(0);
  await page.getByLabel("Raça").selectOption({ label: "Elfos de Aurora" });
  await page.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(
    page.getByText("Raça: Elfos de Aurora", { exact: true }),
  ).toBeVisible();
  await universe("Criaturas");
  await create(
    "Nova criatura",
    { Nome: "Guardião", Comportamento: "Protege o bosque" },
    { Raça: "Elfos de Aurora" },
  );
  await page
    .getByRole("button", { name: "Editar Guardião", exact: true })
    .click();
  await page
    .getByRole("dialog", { name: "Editar criatura", exact: true })
    .getByLabel("Raça")
    .selectOption("");
  await page
    .getByRole("button", { name: "Salvar registro", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const creatures = await (
    await request.get(`${api}/creatures`, { headers })
  ).json();
  expect(
    creatures.find((row: { name: string }) => row.name === "Guardião").race,
  ).toBeNull();
  await universe("Itens");
  await create("Novo item", {
    Nome: "Mapa antigo",
    Tipo: "Artefato",
    Origem: "Biblioteca de Aurora",
  });
  await universe("Locais");
  await create("Novo local", { Nome: "Reino de Aurora", Clima: "Temperado" });
  await create(
    "Novo local",
    { Nome: "Cidade das folhas", Região: "Norte" },
    { "Local ao qual pertence": "Reino de Aurora" },
  );
  await page
    .getByRole("button", { name: "Editar Reino de Aurora", exact: true })
    .click();
  await expect(
    page
      .getByRole("dialog")
      .getByLabel("Local ao qual pertence")
      .locator("option", { hasText: "Cidade das folhas" }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Cancelar", exact: true }).click();
  await universe("Organizações");
  await create(
    "Nova organização",
    { Nome: "Guardiões do bosque", Tipo: "Ordem" },
    { Sede: "Cidade das folhas" },
  );
  await page
    .getByRole("button", {
      name: "Ver detalhes de Guardiões do bosque",
      exact: true,
    })
    .click();
  await create(
    "Adicionar membro",
    {
      "Papel na organização": "Exploradora",
      "Data ou época de entrada": "Ano 12",
    },
    { Personagem: "Clara" },
  );
  await expect(
    page
      .getByRole("dialog", { name: "Guardiões do bosque", exact: true })
      .getByRole("heading", { name: "Clara", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Fechar", exact: true }).click();
  await universe("Regras e lore");
  await create("Nova regra", {
    Título: "Magia das folhas",
    Categoria: "Regra de Magia",
    Descrição: "A magia nasce da memória das árvores.",
  });
  await page
    .getByRole("button", { name: "Timeline / Cronologia", exact: true })
    .click();
  await page.locator("main select").first().selectOption(story.id);
  await page
    .getByRole("tab", { name: "Eventos vinculados", exact: true })
    .click();
  await create(
    "Novo evento vinculado",
    {
      Título: "A chegada de Clara",
      "Data ou época": "Ano 12",
      "Ordem na cronologia": "1",
    },
    {
      "Local do evento": "Cidade das folhas",
      "Capítulo relacionado": "A primeira viagem",
    },
  );
  const linkedTimeline = page.getByRole("list", { name: "Eventos vinculados" });
  const linkedEvent = linkedTimeline
    .getByRole("listitem")
    .filter({ hasText: "A chegada de Clara" });
  await expect(linkedEvent).toBeVisible();
  await expect(linkedEvent.getByText("Ano 12", { exact: true })).toBeVisible();
  expect(
    await linkedEvent.evaluate(
      (event) => getComputedStyle(event, "::before").position,
    ),
  ).toBe("absolute");
  await page
    .getByRole("button", {
      name: "Ver detalhes de A chegada de Clara",
      exact: true,
    })
    .click();
  await create("Adicionar participante", {}, { Personagem: "Clara" });
  await expect(
    page
      .getByRole("dialog", { name: "A chegada de Clara", exact: true })
      .getByRole("heading", { name: "Clara", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Fechar", exact: true }).click();
  await page.reload();
  await universe("Raças");
  page.once("dialog", (dialog) => dialog.accept());
  await page
    .getByRole("button", { name: "Excluir Elfos de Aurora", exact: true })
    .click();
  await expect(
    page.getByRole("alert").filter({ hasText: "vínculo em uso" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Elfos de Aurora", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("combobox", { name: "Livro do universo", exact: true })
    .selectOption(otherStory.id);
  await expect(
    page.getByRole("heading", { name: "Raça de outro livro", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Elfos de Aurora", exact: true }),
  ).toHaveCount(0);
  const backup = await (await request.get(`${api}/backup`, { headers })).json();
  for (const kind of [
    "Race",
    "Creature",
    "Item",
    "Location",
    "Organization",
    "WorldRule",
    "Event",
    "CharacterOrganization",
    "EventCharacter",
  ])
    expect(backup.records[kind].length).toBeGreaterThan(0);
  expect(backup.records.Event[0].chapter.id).toBe(chapter.id);
  expect(
    (await request.post(`${api}/backup`, { headers, data: backup })).ok(),
  ).toBeTruthy();
  await page.reload();
  await universe("Organizações");
  await page
    .getByRole("button", {
      name: "Ver detalhes de Guardiões do bosque",
      exact: true,
    })
    .click();
  await expect(
    page
      .getByRole("dialog", { name: "Guardiões do bosque", exact: true })
      .getByRole("heading", { name: "Clara", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Fechar", exact: true }).click();
  await universe("Itens");
  page.once("dialog", (dialog) => dialog.accept());
  await page
    .getByRole("button", { name: "Excluir Mapa antigo", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Mapa antigo", exact: true }),
  ).toHaveCount(0);
  const otherEmail = await account(request);
  const otherAuth = await (
    await request.post(`${api}/auth/login`, {
      data: { email: otherEmail, password },
    })
  ).json();
  expect(
    await (
      await request.get(`${api}/races`, {
        headers: { Authorization: `Bearer ${otherAuth.accessToken}` },
      })
    ).json(),
  ).toEqual([]);
  await universe("Raças");
  await page.screenshot({
    path: "test-results/universe-catalog-light.png",
    fullPage: true,
  });
  await page
    .getByRole("button", { name: "Configurações", exact: true })
    .click();
  await page
    .getByRole("combobox", { name: "Tema", exact: true })
    .selectOption("dark");
  await page
    .getByRole("button", { name: "Salvar configurações", exact: true })
    .click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.addStyleTag({
    content: "* { transition: none !important; animation: none !important; }",
  });
  await universe("Raças");
  for (const tab of [
    "Raças",
    "Criaturas",
    "Itens",
    "Locais",
    "Organizações",
    "Regras e lore",
  ]) {
    await page.getByRole("tab", { name: tab, exact: true }).click();
    expect(await textContrastIssues(page), `Catálogo: ${tab}`).toEqual([]);
  }
  await page.getByRole("tab", { name: "Raças", exact: true }).click();
  await page.screenshot({
    path: "test-results/universe-catalog-dark.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: "test-results/universe-catalog-mobile.png",
    fullPage: true,
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
  expect(errors).toEqual([]);
});

test("revisão do capítulo preserva edição em conflito e permite recuperar uma cópia", async ({
  page,
  request,
}) => {
  test.setTimeout(120_000);
  page.setDefaultTimeout(15_000);
  const email = await account(request);
  const auth = await (
    await request.post(`${api}/auth/login`, { data: { email, password } })
  ).json();
  const headers = { Authorization: `Bearer ${auth.accessToken}` };
  const story = await (
    await request.post(`${api}/stories`, {
      headers,
      data: { title: "Livro com revisões" },
    })
  ).json();
  const chapter = await (
    await request.post(`${api}/stories/${story.id}/chapters`, {
      headers,
      data: {
        title: "Capítulo disputado",
        content: "<p>Texto inicial</p>",
        status: "IN_REVIEW",
      },
    })
  ).json();
  const path = `${api}/stories/${story.id}/chapters/${chapter.id}`;
  await login(page, email);
  await page
    .getByRole("button", { name: "Espaço de Escrita", exact: true })
    .click();
  const chapterSelect = page
    .locator("select")
    .filter({ has: page.locator(`option[value="${chapter.id}"]`) });
  await chapterSelect.selectOption(chapter.id);
  const editor = page.locator('[contenteditable="true"]').first();
  await editor.fill("Minha edição preservada");
  const remote = await request.put(path, {
    headers,
    data: {
      title: chapter.title,
      content: "<p>Alteração da outra sessão</p>",
      status: "IN_REVIEW",
      revision: chapter.revision,
    },
  });
  expect(remote.status()).toBe(200);
  await page.getByRole("button", { name: "Atualizar", exact: true }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "Este capítulo foi alterado" }),
  ).toBeVisible();
  await expect(editor).toContainText("Minha edição preservada");
  await page
    .getByRole("button", { name: "Comparar versões", exact: true })
    .click();
  const comparison = page.getByRole("dialog", { name: "Comparar versões" });
  await expect(
    comparison.getByText("Minha edição preservada", { exact: true }),
  ).toBeVisible();
  await expect(
    comparison.getByText("Alteração da outra sessão", { exact: true }),
  ).toBeVisible();
  await comparison.getByRole("button", { name: "Fechar", exact: true }).click();
  expect(
    (await (await request.get(path, { headers })).json()).content,
  ).toContain("Alteração da outra sessão");
  // Recarregar a página não pode trocar a revisão da recuperação pela revisão mais nova.
  await page.reload();
  await page
    .getByRole("button", { name: "Espaço de Escrita", exact: true })
    .click();
  await expect(editor).toContainText("Minha edição preservada");
  await page.getByRole("button", { name: "Atualizar", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Salvar minha cópia como novo rascunho" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Salvar minha cópia como novo rascunho" })
    .click();
  await expect
    .poll(
      async () =>
        (
          await (
            await request.get(`${api}/stories/${story.id}/chapters`, {
              headers,
            })
          ).json()
        ).length,
    )
    .toBe(2);
  const records = await (
    await request.get(`${api}/stories/${story.id}/chapters`, { headers })
  ).json();
  expect(
    records.find((row: { id: string }) => row.id === chapter.id).content,
  ).toContain("Alteração da outra sessão");
  expect(
    records.find((row: { status: string }) => row.status === "DRAFT").content,
  ).toContain("Minha edição preservada");
  // O caminho de descarte exige confirmação e carrega a revisão atual antes de editar novamente.
  await page.getByRole("button", { name: "Capítulo", exact: true }).click();
  page.once("dialog", (dialog) => dialog.accept());
  await chapterSelect.selectOption(chapter.id);
  await editor.fill("Segunda edição local");
  const latest = await (await request.get(path, { headers })).json();
  expect(
    (
      await request.put(path, {
        headers,
        data: {
          title: chapter.title,
          content: "<p>Versão final remota</p>",
          revision: latest.revision,
        },
      })
    ).status(),
  ).toBe(200);
  await page.getByRole("button", { name: "Atualizar", exact: true }).click();
  page.once("dialog", (dialog) => dialog.accept());
  await page
    .getByRole("button", { name: "Carregar versão atual do capítulo" })
    .click();
  await expect(editor).toContainText("Versão final remota");
  await editor.fill("Edição após carregar versão atual");
  await page.getByRole("button", { name: "Atualizar", exact: true }).click();
  await expect
    .poll(
      async () => (await (await request.get(path, { headers })).json()).content,
    )
    .toContain("Edição após carregar versão atual");
  await page
    .getByRole("button", { name: "Projetos / Livros", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Ler Capítulo disputado", exact: true })
    .click();
  await page.getByRole("button", { name: "Editar", exact: true }).click();
  const projectEditor = page.locator("[contenteditable=true]");
  await projectEditor.fill("Cópia preservada no editor");
  const beforeReaderConflict = await (
    await request.get(path, { headers })
  ).json();
  expect(
    (
      await request.put(path, {
        headers,
        data: {
          title: chapter.title,
          content: "<p>Outra sessão alterou pelo leitor</p>",
          revision: beforeReaderConflict.revision,
        },
      })
    ).status(),
  ).toBe(200);
  await page.getByRole("button", { name: "Atualizar", exact: true }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "Este capítulo foi alterado" }),
  ).toBeVisible();
  await expect(projectEditor).toContainText("Cópia preservada no editor");
  await page
    .getByRole("button", { name: "Salvar minha cópia como novo rascunho" })
    .click();
  await expect
    .poll(
      async () =>
        (
          await (
            await request.get(`${api}/stories/${story.id}/chapters`, {
              headers,
            })
          ).json()
        ).length,
    )
    .toBe(3);
  expect(
    (await (await request.get(path, { headers })).json()).content,
  ).toContain("Outra sessão alterou pelo leitor");
});
