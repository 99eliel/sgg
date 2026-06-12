import {
  auth,
  db,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut,
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  collection,
  doc,
  addDoc,
  setDoc,
  getDoc,
  getDocs,
  updateDoc,
  deleteDoc,
  query,
  orderBy,
  onSnapshot,
  serverTimestamp
} from "./firebase.js";

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => document.querySelectorAll(selector);

const loginScreen = $("#loginScreen");
const appScreen = $("#appScreen");
const loginForm = $("#loginForm");
const loginEmail = $("#loginEmail");
const loginPassword = $("#loginPassword");
const loginMessage = $("#loginMessage");
const forgotPasswordBtn = $("#forgotPasswordBtn");
const togglePassword = $("#togglePassword");
const logoutBtn = $("#logoutBtn");
const installBtn = $("#installBtn");
const modal = $("#modal");
const modalTitle = $("#modalTitle");
const modalBody = $("#modalBody");
const closeModalBtn = $("#closeModalBtn");

let currentUser = null;
let currentUserData = null;
let currentFarmId = null;
let currentFarmData = null;
let animalsCache = [];
let deferredInstallPrompt = null;
let unsubscribers = [];

const money = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL"
});

function showMessage(text, type = "error") {
  loginMessage.textContent = text || "";
  loginMessage.style.color = type === "success" ? "#166534" : "#b42318";
}

function clearSubscriptions() {
  unsubscribers.forEach((unsub) => {
    if (typeof unsub === "function") unsub();
  });
  unsubscribers = [];
}

function openModal(title, html) {
  modalTitle.textContent = title;
  modalBody.innerHTML = html;
  modal.classList.remove("hidden");
}

function closeModal() {
  modal.classList.add("hidden");
  modalBody.innerHTML = "";
}

closeModalBtn.addEventListener("click", closeModal);
modal.addEventListener("click", (e) => {
  if (e.target === modal) closeModal();
});

togglePassword.addEventListener("click", () => {
  loginPassword.type = loginPassword.type === "password" ? "text" : "password";
});

loginForm.addEventListener("submit", async (e) => {
  e.preventDefault();

  try {
    showMessage("Entrando...", "success");

    await signInWithEmailAndPassword(
      auth,
      loginEmail.value.trim(),
      loginPassword.value
    );
  } catch (error) {
    console.error(error);
    showMessage("Não foi possível entrar. Confira o e-mail, a senha e as regras do Firebase.");
  }
});

forgotPasswordBtn.addEventListener("click", async () => {
  const email = loginEmail.value.trim();

  if (!email) {
    showMessage("Digite seu e-mail no campo acima para recuperar a senha.");
    return;
  }

  try {
    await sendPasswordResetEmail(auth, email);
    showMessage("E-mail de recuperação enviado. Verifique também a caixa de spam.", "success");
  } catch (error) {
    console.error(error);
    showMessage("Não foi possível enviar a recuperação de senha.");
  }
});

logoutBtn.addEventListener("click", async () => {
  await signOut(auth);
});

onAuthStateChanged(auth, async (user) => {
  clearSubscriptions();

  if (!user) {
    currentUser = null;
    currentUserData = null;
    currentFarmId = null;
    loginScreen.classList.remove("hidden");
    appScreen.classList.add("hidden");
    return;
  }

  currentUser = user;

  try {
    const userRef = doc(db, "users", user.uid);
    const snap = await getDoc(userRef);

    if (!snap.exists()) {
      showMessage("Usuário autenticado, mas sem documento em users no Firestore.");
      await signOut(auth);
      return;
    }

    currentUserData = snap.data();

    if (currentUserData.ativo !== true) {
      showMessage("Seu usuário está inativo.");
      await signOut(auth);
      return;
    }

    currentFarmId = currentUserData.fazendaAtualId;

    if (!currentFarmId) {
      showMessage("Usuário sem fazendaAtualId configurado.");
      await signOut(auth);
      return;
    }

    await loadFarm();

    loginScreen.classList.add("hidden");
    appScreen.classList.remove("hidden");

    $("#userName").textContent = currentUserData.nome || user.email;
    $("#userRole").textContent = currentUserData.role || "sem permissão";

    startRealtime();
  } catch (error) {
    console.error(error);
    showMessage("Erro ao carregar usuário. Verifique se os campos são boolean/array e se a coleção é fazendas.");
    await signOut(auth);
  }
});

async function loadFarm() {
  const farmRef = doc(db, "fazenda", currentFarmId);
  const farmSnap = await getDoc(farmRef);

  if (!farmSnap.exists()) {
    throw new Error("Fazenda não encontrada. Confira se a coleção se chama fazenda.");
  }

  currentFarmData = farmSnap.data();
  $("#farmName").textContent = currentFarmData.nome || "Fazenda sem nome";
}

function farmCollection(name) {
  if (!currentFarmId) throw new Error("Fazenda atual não encontrada.");
  return collection(db, "fazenda", currentFarmId, name);
}

function startRealtime() {
  listenAnimals();
  listenVaccines();
  listenFinance();
  listenFarms();
  listenStock();
  listenEmployees();
}

// MENU
$$(".menu-item").forEach((btn) => {
  btn.addEventListener("click", () => {
    $$(".menu-item").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");

    const page = btn.dataset.page;
    $$(".page").forEach((p) => p.classList.remove("active"));
    $(`#${page}Page`).classList.add("active");

    $("#pageTitle").textContent = btn.textContent.replace(/[^\p{L}\p{N}\s]/gu, "").trim();

    $(".sidebar").classList.remove("open");
  });
});

$("#mobileMenuBtn").addEventListener("click", () => {
  $(".sidebar").classList.toggle("open");
});

// ANIMAIS
function listenAnimals() {
  const q = query(farmCollection("animais"), orderBy("criadoEm", "desc"));

  const unsub = onSnapshot(q, (snapshot) => {
    animalsCache = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
    renderAnimals();
    $("#totalAnimais").textContent = animalsCache.length;
  }, (error) => {
    console.error("Erro animais:", error);
  });

  unsubscribers.push(unsub);
}

function renderAnimals() {
  const term = ($("#animalSearch").value || "").toLowerCase();

  const filtered = animalsCache.filter((animal) => {
    const text = `${animal.brinco || ""} ${animal.nome || ""} ${animal.raca || ""} ${animal.tipo || ""}`.toLowerCase();
    return text.includes(term);
  });

  $("#animalsTable").innerHTML = filtered.map((animal) => `
    <tr>
      <td>${animal.brinco || "-"}</td>
      <td>${animal.nome || "-"}</td>
      <td>${animal.tipo || "-"}</td>
      <td>${animal.raca || "-"}</td>
      <td>${animal.peso || "-"} kg</td>
      <td>${animal.sexo || "-"}</td>
      <td>${animal.status || "ativo"}</td>
      <td>
        <div class="actions">
          <button class="icon-btn" data-edit-animal="${animal.id}">Editar</button>
          <button class="icon-btn" data-delete-animal="${animal.id}">Excluir</button>
        </div>
      </td>
    </tr>
  `).join("");

  $$("[data-edit-animal]").forEach((btn) => {
    btn.addEventListener("click", () => openAnimalForm(btn.dataset.editAnimal));
  });

  $$("[data-delete-animal]").forEach((btn) => {
    btn.addEventListener("click", () => deleteAnimal(btn.dataset.deleteAnimal));
  });
}

$("#animalSearch").addEventListener("input", renderAnimals);
$("#addAnimalBtn").addEventListener("click", () => openAnimalForm());

function openAnimalForm(id = null) {
  const animal = id ? animalsCache.find((a) => a.id === id) : {};

  openModal(id ? "Editar animal" : "Novo animal", `
    <form id="animalForm" class="form-grid">
      <label>Brinco
        <input name="brinco" value="${animal?.brinco || ""}" required>
      </label>

      <label>Nome
        <input name="nome" value="${animal?.nome || ""}" required>
      </label>

      <label>Tipo
        <select name="tipo" required>
          ${option("Bezerro", animal?.tipo)}
          ${option("Novilha", animal?.tipo)}
          ${option("Vaca", animal?.tipo)}
          ${option("Touro", animal?.tipo)}
          ${option("Boi", animal?.tipo)}
        </select>
      </label>

      <label>Raça
        <input name="raca" value="${animal?.raca || ""}" required>
      </label>

      <label>Peso
        <input name="peso" type="number" step="0.01" value="${animal?.peso || ""}" required>
      </label>

      <label>Data de nascimento
        <input name="dataNascimento" type="date" value="${animal?.dataNascimento || ""}" required>
      </label>

      <label>Sexo
        <select name="sexo" required>
          ${option("Macho", animal?.sexo)}
          ${option("Fêmea", animal?.sexo)}
        </select>
      </label>

      <label>Origem
        <select name="origem">
          ${option("nascimento", animal?.origem)}
          ${option("compra", animal?.origem)}
        </select>
      </label>

      <label>Valor de compra
        <input name="valorCompra" type="number" step="0.01" value="${animal?.valorCompra || ""}">
      </label>

      <label>Valor de venda
        <input name="valorVenda" type="number" step="0.01" value="${animal?.valorVenda || ""}">
      </label>

      <label>Data de aquisição
        <input name="dataAquisicao" type="date" value="${animal?.dataAquisicao || ""}">
      </label>

      <label>Status
        <select name="status">
          ${option("ativo", animal?.status)}
          ${option("inativo", animal?.status)}
        </select>
      </label>

      <label>Pai
        <select name="paiId">
          <option value="">Não informado</option>
          ${animalsCache.map((a) => `<option value="${a.id}" ${animal?.paiId === a.id ? "selected" : ""}>${a.brinco || ""} - ${a.nome || ""}</option>`).join("")}
        </select>
      </label>

      <label>Mãe
        <select name="maeId">
          <option value="">Não informado</option>
          ${animalsCache.map((a) => `<option value="${a.id}" ${animal?.maeId === a.id ? "selected" : ""}>${a.brinco || ""} - ${a.nome || ""}</option>`).join("")}
        </select>
      </label>

      <label class="full">Observações
        <textarea name="observacoes" rows="3">${animal?.observacoes || ""}</textarea>
      </label>

      <button class="btn primary full" type="submit">Salvar animal</button>
    </form>
  `);

  $("#animalForm").addEventListener("submit", async (e) => {
    e.preventDefault();

    const data = Object.fromEntries(new FormData(e.target).entries());

    data.peso = Number(data.peso || 0);
    data.valorCompra = Number(data.valorCompra || 0);
    data.valorVenda = Number(data.valorVenda || 0);
    data.atualizadoEm = serverTimestamp();

    if (id) {
      await updateDoc(doc(db, "fazenda", currentFarmId, "animais", id), data);
    } else {
      data.criadoEm = serverTimestamp();
      await addDoc(farmCollection("animais"), data);
    }

    closeModal();
  });
}

async function deleteAnimal(id) {
  if (!confirm("Deseja excluir este animal?")) return;
  await deleteDoc(doc(db, "fazenda", currentFarmId, "animais", id));
}

function option(value, selected) {
  return `<option value="${value}" ${value === selected ? "selected" : ""}>${value}</option>`;
}

// FAZENDAS
function listenFarms() {
  const farms = currentUserData.fazendas || [];
  const list = $("#farmsList");
  list.innerHTML = "";

  farms.forEach(async (farmId) => {
    const snap = await getDoc(doc(db, "fazenda", farmId));
    if (!snap.exists()) return;

    const farm = snap.data();

    const card = document.createElement("div");
    card.className = "item-card";
    card.innerHTML = `
      <div>
        <strong>${farm.nome || "Fazenda sem nome"}</strong>
        <p>${farm.cidade || "-"} - ${farm.estado || "-"}</p>
      </div>
      <button class="btn secondary" data-select-farm="${farmId}">Usar</button>
    `;
    list.appendChild(card);

    card.querySelector("[data-select-farm]").addEventListener("click", async () => {
      await updateDoc(doc(db, "users", currentUser.uid), { fazendaAtualId: farmId });
      location.reload();
    });
  });
}

$("#addFarmBtn").addEventListener("click", () => {
  openModal("Nova fazenda", `
    <form id="farmForm" class="form-grid">
      <label>Nome da fazenda
        <input name="nome" required>
      </label>
      <label>Proprietário
        <input name="proprietario" required>
      </label>
      <label>Cidade
        <input name="cidade" required>
      </label>
      <label>Estado
        <input name="estado" value="GO" required>
      </label>
      <button class="btn primary full" type="submit">Salvar fazenda</button>
    </form>
  `);

  $("#farmForm").addEventListener("submit", async (e) => {
    e.preventDefault();

    const data = Object.fromEntries(new FormData(e.target).entries());

    const farmRef = await addDoc(collection(db, "fazenda"), {
      ...data,
      ativa: true,
      criadoPor: currentUser.uid,
      criadoEm: serverTimestamp()
    });

    const fazendas = Array.isArray(currentUserData.fazendas) ? currentUserData.fazendas : [];
    fazendas.push(farmRef.id);

    await updateDoc(doc(db, "users", currentUser.uid), {
      fazendas,
      fazendaAtualId: farmRef.id
    });

    closeModal();
    location.reload();
  });
});

// VACINAS
function listenVaccines() {
  const q = query(farmCollection("vacinas"), orderBy("dataAgendada", "asc"));

  const unsub = onSnapshot(q, (snapshot) => {
    const list = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
    renderVaccines(list);
    updateVaccineCounters(list);
  }, (error) => console.error("Erro vacinas:", error));

  unsubscribers.push(unsub);
}

function renderVaccines(items) {
  $("#healthList").innerHTML = items.map((v) => `
    <div class="item-card">
      <div>
        <strong>${v.nome || "Vacina"}</strong>
        <p>Animal: ${animalName(v.animalId)} | Data: ${v.dataAgendada || "-"} | Status: ${v.status || "agendada"}</p>
      </div>
      <button class="icon-btn" data-apply-vaccine="${v.id}">Aplicada</button>
    </div>
  `).join("");

  $$("[data-apply-vaccine]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      await updateDoc(doc(db, "fazenda", currentFarmId, "vacinas", btn.dataset.applyVaccine), {
        status: "aplicada",
        dataAplicacao: new Date().toISOString().slice(0, 10),
        atualizadoEm: serverTimestamp()
      });
    });
  });
}

$("#addVaccineBtn").addEventListener("click", () => {
  openModal("Agendar vacina", `
    <form id="vaccineForm" class="form-grid">
      <label>Nome da vacina
        <input name="nome" required>
      </label>

      <label>Animal
        <select name="animalId" required>
          ${animalsCache.map((a) => `<option value="${a.id}">${a.brinco || ""} - ${a.nome || ""}</option>`).join("")}
        </select>
      </label>

      <label>Data agendada
        <input name="dataAgendada" type="date" required>
      </label>

      <label>Veterinário responsável
        <input name="veterinario">
      </label>

      <label>Próxima dose
        <input name="proximaDose" type="date">
      </label>

      <label class="full">Observação
        <textarea name="observacao" rows="3"></textarea>
      </label>

      <button class="btn primary full" type="submit">Salvar vacina</button>
    </form>
  `);

  $("#vaccineForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.target).entries());

    await addDoc(farmCollection("vacinas"), {
      ...data,
      status: "agendada",
      criadoEm: serverTimestamp()
    });

    closeModal();
  });
});

function updateVaccineCounters(vaccines) {
  const today = new Date().toISOString().slice(0, 10);
  $("#vacinasHoje").textContent = vaccines.filter((v) => v.dataAgendada === today && v.status !== "aplicada").length;
  $("#vacinasVencidas").textContent = vaccines.filter((v) => v.dataAgendada < today && v.status !== "aplicada").length;
}

function animalName(id) {
  const animal = animalsCache.find((a) => a.id === id);
  if (!animal) return "não encontrado";
  return `${animal.brinco || ""} - ${animal.nome || ""}`;
}

// ESTOQUE
function listenStock() {
  const q = query(farmCollection("estoque"), orderBy("criadoEm", "desc"));

  const unsub = onSnapshot(q, (snapshot) => {
    const items = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));

    $("#stockList").innerHTML = items.map((item) => `
      <div class="item-card">
        <div>
          <strong>${item.nome || "Item"}</strong>
          <p>${item.categoria || "-"} | Quantidade: ${item.quantidade || 0} | Validade: ${item.validade || "-"}</p>
        </div>
      </div>
    `).join("");
  });

  unsubscribers.push(unsub);
}

$("#addStockBtn").addEventListener("click", () => {
  openModal("Novo item de estoque", `
    <form id="stockForm" class="form-grid">
      <label>Nome
        <input name="nome" required>
      </label>
      <label>Categoria
        <select name="categoria">
          <option>Vacina</option>
          <option>Medicamento</option>
          <option>Suplemento</option>
          <option>Ração</option>
        </select>
      </label>
      <label>Quantidade
        <input name="quantidade" type="number" required>
      </label>
      <label>Validade
        <input name="validade" type="date">
      </label>
      <label class="full">Fornecedor
        <input name="fornecedor">
      </label>
      <button class="btn primary full" type="submit">Salvar item</button>
    </form>
  `);

  $("#stockForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.target).entries());
    data.quantidade = Number(data.quantidade || 0);

    await addDoc(farmCollection("estoque"), {
      ...data,
      criadoEm: serverTimestamp()
    });

    closeModal();
  });
});

// FINANCEIRO
function listenFinance() {
  const q = query(farmCollection("financeiro"), orderBy("criadoEm", "desc"));

  const unsub = onSnapshot(q, (snapshot) => {
    const items = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
    let saldo = 0;

    $("#financeList").innerHTML = items.map((item) => {
      const valor = Number(item.valor || 0);
      saldo += item.tipo === "receita" ? valor : -valor;

      return `
        <div class="item-card">
          <div>
            <strong>${item.descricao || "Lançamento"}</strong>
            <p>${item.tipo || "-"} | ${money.format(valor)} | ${item.categoria || "-"}</p>
          </div>
        </div>
      `;
    }).join("");

    $("#saldoFinanceiro").textContent = money.format(saldo);
  });

  unsubscribers.push(unsub);
}

$("#addFinanceBtn").addEventListener("click", () => {
  openModal("Novo lançamento financeiro", `
    <form id="financeForm" class="form-grid">
      <label>Tipo
        <select name="tipo">
          <option value="receita">Receita</option>
          <option value="despesa">Despesa</option>
        </select>
      </label>
      <label>Categoria
        <select name="categoria">
          <option>Compra de animais</option>
          <option>Venda de animais</option>
          <option>Custo veterinário</option>
          <option>Alimentação</option>
          <option>Medicamentos</option>
          <option>Outro</option>
        </select>
      </label>
      <label>Valor
        <input name="valor" type="number" step="0.01" required>
      </label>
      <label>Data
        <input name="data" type="date" required>
      </label>
      <label class="full">Descrição
        <textarea name="descricao" rows="3"></textarea>
      </label>
      <button class="btn primary full" type="submit">Salvar lançamento</button>
    </form>
  `);

  $("#financeForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.target).entries());
    data.valor = Number(data.valor || 0);

    await addDoc(farmCollection("financeiro"), {
      ...data,
      criadoEm: serverTimestamp()
    });

    closeModal();
  });
});

// FUNCIONÁRIOS
function listenEmployees() {
  const q = query(farmCollection("funcionarios"), orderBy("criadoEm", "desc"));

  const unsub = onSnapshot(q, (snapshot) => {
    const items = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));

    $("#employeesList").innerHTML = items.map((f) => `
      <div class="item-card">
        <div>
          <strong>${f.nome || "Funcionário"}</strong>
          <p>${f.cargo || "-"} | ${f.email || "-"} | ${f.role || "-"}</p>
        </div>
      </div>
    `).join("");
  }, (error) => console.error("Erro funcionários:", error));

  unsubscribers.push(unsub);
}

$("#addEmployeeBtn").addEventListener("click", () => {
  openModal("Novo funcionário", `
    <form id="employeeForm" class="form-grid">
      <label>Nome completo
        <input name="nome" required>
      </label>
      <label>Cargo
        <input name="cargo" required>
      </label>
      <label>E-mail / usuário
        <input name="email" type="email" required>
      </label>
      <label>Senha inicial
        <input name="senha" type="password" required minlength="6">
      </label>
      <label class="full">Permissão
        <select name="role">
          <option value="visualizacao">Somente visualização</option>
          <option value="cadastro_animais">Cadastro de animais</option>
          <option value="gestao_sanitaria">Gestão sanitária</option>
          <option value="acesso_completo">Acesso completo</option>
          <option value="admin">Administrador</option>
        </select>
      </label>
      <button class="btn primary full" type="submit">Cadastrar funcionário</button>
      <p class="full">Observação: ao criar funcionário pelo navegador, o login atual pode trocar para o novo usuário. Se isso acontecer, saia e entre novamente como admin.</p>
    </form>
  `);

  $("#employeeForm").addEventListener("submit", async (e) => {
    e.preventDefault();

    const data = Object.fromEntries(new FormData(e.target).entries());

    const credential = await createUserWithEmailAndPassword(auth, data.email, data.senha);

    await setDoc(doc(db, "users", credential.user.uid), {
      nome: data.nome,
      email: data.email,
      role: data.role,
      ativo: true,
      fazendaAtualId: currentFarmId,
      fazendas: [currentFarmId],
      criadoEm: serverTimestamp()
    });

    await addDoc(farmCollection("funcionarios"), {
      uid: credential.user.uid,
      nome: data.nome,
      cargo: data.cargo,
      email: data.email,
      role: data.role,
      ativo: true,
      criadoEm: serverTimestamp()
    });

    alert("Funcionário criado. Entre novamente com o usuário administrador, se necessário.");
    closeModal();
  });
});

// RELATÓRIOS
$("#printReportBtn").addEventListener("click", () => {
  window.print();
});

$("#exportCsvBtn").addEventListener("click", () => {
  const header = ["Brinco", "Nome", "Tipo", "Raça", "Peso", "Sexo", "Status"];
  const rows = animalsCache.map((a) => [
    a.brinco || "",
    a.nome || "",
    a.tipo || "",
    a.raca || "",
    a.peso || "",
    a.sexo || "",
    a.status || ""
  ]);

  const csv = [header, ...rows]
    .map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(";"))
    .join("\n");

  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);

  const a = document.createElement("a");
  a.href = url;
  a.download = "relatorio-animais-sgg.csv";
  a.click();

  URL.revokeObjectURL(url);
});

// PWA
window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  deferredInstallPrompt = event;
  installBtn.classList.remove("hidden");
});

installBtn.addEventListener("click", async () => {
  if (!deferredInstallPrompt) return;

  deferredInstallPrompt.prompt();
  await deferredInstallPrompt.userChoice;
  deferredInstallPrompt = null;
  installBtn.classList.add("hidden");
});

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("./service-worker.js").catch(console.error);
}
