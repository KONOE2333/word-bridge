const DEFAULTS = { provider: "mymemory", deeplKey: "", deeplPlan: "free", azureKey: "", azureRegion: "" };

document.addEventListener("DOMContentLoaded", restore);
document.querySelectorAll("input[name='provider']").forEach((input) => input.addEventListener("change", updateVisibility));
document.querySelector("#save").addEventListener("click", save);

async function restore() {
  const settings = await chrome.storage.local.get(DEFAULTS);
  document.querySelector(`input[name='provider'][value='${settings.provider}']`).checked = true;
  document.querySelector("#deeplKey").value = settings.deeplKey;
  document.querySelector("#deeplPlan").value = settings.deeplPlan;
  document.querySelector("#azureKey").value = settings.azureKey;
  document.querySelector("#azureRegion").value = settings.azureRegion;
  updateVisibility();
}

async function save() {
  const provider = document.querySelector("input[name='provider']:checked").value;
  await chrome.storage.local.set({
    provider,
    deeplKey: document.querySelector("#deeplKey").value.trim(),
    deeplPlan: document.querySelector("#deeplPlan").value,
    azureKey: document.querySelector("#azureKey").value.trim(),
    azureRegion: document.querySelector("#azureRegion").value.trim()
  });
  const status = document.querySelector("#status");
  status.textContent = "已保存";
  setTimeout(() => { status.textContent = ""; }, 1600);
}

function updateVisibility() {
  const selected = document.querySelector("input[name='provider']:checked")?.value;
  document.querySelectorAll(".fields").forEach((group) => group.classList.toggle("visible", group.dataset.for === selected));
}
