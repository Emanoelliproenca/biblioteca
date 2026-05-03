const API_URL = "https://gutendex.com/books/";
const LANGUAGE = "pt";
const HISTORY_LIMIT = 20;

const elements = {
  books: document.getElementById("livros"),
  counter: document.getElementById("contadorLivros"),
  form: document.getElementById("searchForm"),
  nextPage: document.getElementById("nextPage"),
  pageNumber: document.getElementById("numeroPagina"),
  pagination: document.getElementById("paginationControls"),
  previousPage: document.getElementById("previousPage"),
  resultSummary: document.getElementById("resultSummary"),
  search: document.getElementById("busca"),
  themeToggle: document.getElementById("themeToggle"),
  viewStatus: document.getElementById("viewStatus"),
};

const state = {
  currentPage: 1,
  favorites: readStorage("favoritos", []),
  lastResults: [],
  nextPageUrl: null,
  query: "",
  view: "catalog",
};

function readStorage(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) || fallback;
  } catch {
    return fallback;
  }
}

function writeStorage(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function setTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  elements.themeToggle.textContent = theme === "dark" ? "Modo claro" : "Modo escuro";
}

function initializeTheme() {
  const storedTheme = localStorage.getItem("theme");
  const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  setTheme(storedTheme || (prefersDark ? "dark" : "light"));
}

function toggleTheme() {
  const currentTheme = document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
  const nextTheme = currentTheme === "dark" ? "light" : "dark";
  localStorage.setItem("theme", nextTheme);
  setTheme(nextTheme);
}

function updatePageNumber() {
  elements.pageNumber.textContent = state.currentPage;
  elements.previousPage.disabled = state.currentPage === 1 || state.view !== "catalog";
  elements.nextPage.disabled = !state.nextPageUrl || state.view !== "catalog";
  elements.pagination.hidden = state.view !== "catalog";
}

function buildCatalogUrl() {
  const params = new URLSearchParams({
    languages: LANGUAGE,
    page: state.currentPage,
  });

  if (state.query) {
    params.set("search", state.query);
  }

  return `${API_URL}?${params.toString()}`;
}

async function fetchBooks(url) {
  const response = await fetch(url);

  if (!response.ok) {
    throw new Error("Nao foi possivel carregar o acervo agora.");
  }

  return response.json();
}

async function updateBookCounter() {
  try {
    const data = await fetchBooks(`${API_URL}?languages=${LANGUAGE}`);
    const total = data.count || 0;
    elements.counter.textContent = `${total.toLocaleString("pt-BR")} livros`;
  } catch {
    elements.counter.textContent = "Acervo online";
  }
}

async function loadCatalog() {
  state.view = "catalog";
  setLoading("Buscando livros...");

  try {
    const data = await fetchBooks(buildCatalogUrl());
    state.lastResults = data.results || [];
    state.nextPageUrl = data.next;
    renderBooks(state.lastResults);
    updateCatalogSummary(data.count || 0);
  } catch (error) {
    renderError(error.message);
  } finally {
    updatePageNumber();
  }
}

function updateCatalogSummary(total) {
  const queryText = state.query ? ` para "${state.query}"` : "";
  const resultText = total === 1 ? "1 livro encontrado" : `${total.toLocaleString("pt-BR")} livros encontrados`;
  elements.resultSummary.textContent = `${resultText}${queryText}.`;
  elements.viewStatus.textContent = state.query ? "Resultado da busca" : "Encontre titulos por nome, autor ou assunto";
}

function setLoading(message) {
  elements.books.innerHTML = "";
  elements.resultSummary.textContent = message;
  elements.books.append(createMessage("empty-state", message));
}

function renderBooks(books) {
  elements.books.innerHTML = "";

  if (!books.length) {
    elements.books.append(createMessage("empty-state", "Nenhum livro encontrado para esta busca."));
    return;
  }

  books.forEach((book) => {
    elements.books.append(createBookCard(book));
  });
}

function createBookCard(book) {
  const column = document.createElement("div");
  column.className = "col-md-6 col-lg-4";

  const card = document.createElement("article");
  card.className = "card";

  const body = document.createElement("div");
  body.className = "card-body";

  const title = document.createElement("h3");
  title.className = "card-title";
  title.textContent = book.title || "Titulo indisponivel";

  const meta = document.createElement("div");
  meta.className = "book-meta";
  meta.append(createMetaLine("Autor", formatAuthors(book.authors)));
  meta.append(createMetaLine("Idioma", "Portugues"));

  const actions = document.createElement("div");
  actions.className = "card-actions";

  const readLink = document.createElement("a");
  readLink.className = "btn btn-success";
  readLink.href = getReadableFormat(book.formats);
  readLink.target = "_blank";
  readLink.rel = "noopener noreferrer";
  readLink.textContent = "Ler livro";
  readLink.addEventListener("click", () => registerHistory(book.title));

  const favoriteButton = document.createElement("button");
  favoriteButton.className = `favorite${isFavorite(book.id) ? " active" : ""}`;
  favoriteButton.type = "button";
  favoriteButton.textContent = "♥";
  favoriteButton.setAttribute("aria-label", `Favoritar ${book.title}`);
  favoriteButton.setAttribute("aria-pressed", String(isFavorite(book.id)));
  favoriteButton.addEventListener("click", () => toggleFavorite(book.id, favoriteButton));

  actions.append(readLink, favoriteButton);
  body.append(title, meta, actions);
  card.append(body);
  column.append(card);

  return column;
}

function createMetaLine(label, value) {
  const line = document.createElement("p");
  line.className = "mb-0";
  line.textContent = `${label}: ${value}`;
  return line;
}

function formatAuthors(authors = []) {
  if (!authors.length) {
    return "Autor desconhecido";
  }

  return authors.map((author) => author.name).filter(Boolean).join(", ");
}

function getReadableFormat(formats = {}) {
  const preferredKeys = [
    "application/pdf",
    "text/html",
    "text/plain; charset=utf-8",
    "text/plain",
  ];

  const directMatch = preferredKeys.map((key) => formats[key]).find(Boolean);

  if (directMatch) {
    return directMatch;
  }

  return Object.entries(formats).find(([type]) => type.includes("text/html") || type.includes("pdf"))?.[1] || "#";
}

function createMessage(className, message) {
  const wrapper = document.createElement("div");
  wrapper.className = "col-12";

  const content = document.createElement("div");
  content.className = className;
  content.textContent = message;

  wrapper.append(content);
  return wrapper;
}

function renderError(message) {
  elements.books.innerHTML = "";
  elements.books.append(createMessage("error-state", message));
  elements.resultSummary.textContent = "Nao foi possivel carregar os livros.";
}

function isFavorite(bookId) {
  return state.favorites.includes(bookId);
}

function toggleFavorite(bookId, button) {
  if (isFavorite(bookId)) {
    state.favorites = state.favorites.filter((id) => id !== bookId);
  } else {
    state.favorites = [...state.favorites, bookId];
  }

  writeStorage("favoritos", state.favorites);

  const active = isFavorite(bookId);
  button.classList.toggle("active", active);
  button.setAttribute("aria-pressed", String(active));

  if (state.view === "favorites" && !active) {
    renderFavorites();
  }
}

async function renderFavorites() {
  state.view = "favorites";
  elements.search.value = "";
  elements.viewStatus.textContent = "Livros salvos neste navegador";
  elements.resultSummary.textContent = "Favoritos";
  updatePageNumber();

  if (!state.favorites.length) {
    elements.books.innerHTML = "";
    elements.books.append(createMessage("empty-state", "Voce ainda nao adicionou livros aos favoritos."));
    return;
  }

  setLoading("Carregando favoritos...");

  try {
    const ids = state.favorites.join(",");
    const data = await fetchBooks(`${API_URL}?ids=${ids}&languages=${LANGUAGE}`);
    renderBooks(data.results || []);
    elements.resultSummary.textContent = `${state.favorites.length} favoritos salvos.`;
  } catch (error) {
    renderError(error.message);
  }
}

function registerHistory(title) {
  if (!title) {
    return;
  }

  const history = readStorage("historico", []);
  const item = {
    date: new Date().toLocaleString("pt-BR"),
    title,
  };

  writeStorage("historico", [item, ...history].slice(0, HISTORY_LIMIT));
}

function renderHistory() {
  state.view = "history";
  elements.search.value = "";
  elements.viewStatus.textContent = "Ultimos livros acessados neste navegador";
  elements.resultSummary.textContent = "Historico de leitura";
  updatePageNumber();

  const history = readStorage("historico", []);
  elements.books.innerHTML = "";

  if (!history.length) {
    elements.books.append(createMessage("empty-state", "Nenhum livro foi aberto ainda."));
    return;
  }

  const column = document.createElement("div");
  column.className = "col-12";

  const list = document.createElement("div");
  list.className = "history-list";

  history.forEach((item) => {
    const row = document.createElement("div");
    row.className = "history-item";

    const title = document.createElement("strong");
    title.textContent = item.title;

    const date = document.createElement("span");
    date.className = "text-muted";
    date.textContent = item.date;

    row.append(title, date);
    list.append(row);
  });

  column.append(list);
  elements.books.append(column);
}

function handleSearch(event) {
  event.preventDefault();
  state.query = elements.search.value.trim();
  state.currentPage = 1;
  loadCatalog();
}

function changePage(direction) {
  if (direction === "previous" && state.currentPage > 1) {
    state.currentPage -= 1;
  }

  if (direction === "next" && state.nextPageUrl) {
    state.currentPage += 1;
  }

  loadCatalog();
}

function bindEvents() {
  elements.themeToggle.addEventListener("click", toggleTheme);
  elements.form.addEventListener("submit", handleSearch);
  elements.previousPage.addEventListener("click", () => changePage("previous"));
  elements.nextPage.addEventListener("click", () => changePage("next"));

  document.querySelectorAll("[data-view]").forEach((button) => {
    button.addEventListener("click", () => {
      if (button.dataset.view === "favorites") {
        renderFavorites();
      }

      if (button.dataset.view === "history") {
        renderHistory();
      }
    });
  });
}

initializeTheme();
bindEvents();
updatePageNumber();
updateBookCounter();
loadCatalog();
