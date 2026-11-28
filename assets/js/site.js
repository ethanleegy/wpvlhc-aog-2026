const baseUrl = "https://us-central1-wpvlhc-aog-2026.cloudfunctions.net/api/v1/";
const invitationSections = document.querySelectorAll(".show-page");
if (invitationSections.length) setTimeout(showPage, 100);

function showPage() {
  const showPages = document.querySelectorAll(".show-page");

  showPages.forEach((page) => {
    page.style.display = "block";
  });

  initializeScrollReveals();
}

function initializeScrollReveals() {
  const revealItems = document.querySelectorAll("[data-scroll-reveal]");
  if (
    !revealItems.length
    || !("IntersectionObserver" in window)
    || window.matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    return;
  }

  document.documentElement.dataset.scrollAnimations = "ready";
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.dataset.scrollVisible = "true";
      observer.unobserve(entry.target);
    });
  }, { threshold: 0.20, rootMargin: "0px 0px -20% 0px" });

  revealItems.forEach((item) => observer.observe(item));
}

let anchorScrollFrame = 0;
const cancelAnchorScroll = () => {
  if (!anchorScrollFrame) return;
  cancelAnimationFrame(anchorScrollFrame);
  anchorScrollFrame = 0;
};

document.querySelectorAll('a[href="#invitation"], a[href="#bring"]').forEach((link) => {
  link.addEventListener("click", (event) => {
    const target = document.querySelector(link.getAttribute("href"));
    if (!target) return;

    event.preventDefault();
    cancelAnchorScroll();
    history.pushState(null, "", link.getAttribute("href"));

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      target.scrollIntoView();
      return;
    }

    const startY = window.scrollY;
    const distance = target.getBoundingClientRect().top;
    const duration = Math.min(Math.max(Math.abs(distance) * 0.75, 800), 1800);
    const startTime = performance.now();

    const animateScroll = (time) => {
      const progress = Math.min((time - startTime) / duration, 1);
      const smoothProgress = progress < 0.5
        ? 4 * progress ** 3
        : 1 - ((-2 * progress + 2) ** 3) / 2;
      const easedProgress = progress * 0.2 + smoothProgress * 0.8;
      window.scrollTo(0, startY + distance * easedProgress);

      if (progress < 1) {
        anchorScrollFrame = requestAnimationFrame(animateScroll);
      } else {
        anchorScrollFrame = 0;
      }
    };

    anchorScrollFrame = requestAnimationFrame(animateScroll);
  });
});

window.addEventListener("wheel", cancelAnchorScroll, { passive: true });
window.addEventListener("touchstart", cancelAnchorScroll, { passive: true });
window.addEventListener("keydown", (event) => {
  if (["ArrowDown", "ArrowUp", "PageDown", "PageUp", "Home", "End", " "].includes(event.key)) {
    cancelAnchorScroll();
  }
});

const rsvpForm = document.querySelector("#rsvp");
const bringSection = document.querySelector("#bring");
const guestDetails = document.querySelector("#guest-details");
const plusOneYesRadio = document.querySelector("#plus-one");
const plusOneNoRadio = document.querySelector("#plus-one-no");
const plusOneDetails = document.querySelector("#plus-one-details");
const plusOneNameInput = document.querySelector("#plus-one-name");
const rsvpMessage = document.querySelector("#rsvp-message");
const contributionPrompt = document.querySelector("#contribution-prompt");
const submitButton = document.querySelector("#submit");
const submitWrapper = document.querySelector("#submit-wrapper");
const dishForm = document.querySelector("#dish-form");
const dishCount = document.querySelector("#dish-count");
const foodOptions = document.querySelector("#food-options");
const foodOptionsMessage = document.querySelector("#food-options-message");
const dishSelectionMessage = "Please select at least one food contribution.";
let pendingRegistration = null;
let foodOptionsLoaded = false;

function setFoodOptionsMessageStyles(isError) {
  foodOptionsMessage.classList.toggle("text-[12px]", !isError);
  foodOptionsMessage.classList.toggle("text-lg", isError);
  foodOptionsMessage.classList.toggle("font-bold", isError);
  foodOptionsMessage.classList.toggle("text-[#fffaf1]/70", !isError);
  foodOptionsMessage.classList.toggle("text-white", isError);
  foodOptionsMessage.classList.toggle("bg-red", isError);
  foodOptionsMessage.classList.toggle("px-4", isError);
  foodOptionsMessage.classList.toggle("rounded-xl", isError);
  foodOptionsMessage.classList.toggle("mt-[10px]", isError);
  foodOptionsMessage.classList.toggle("rsvp-error-toast", isError);
}

function setFoodOptionsMessage(message, isError = false) {
  foodOptionsMessage.textContent = message;
  foodOptionsMessage.hidden = !message;
  setFoodOptionsMessageStyles(isError);
}

function clearFoodOptionsError() {
  if (foodOptionsMessage.classList.contains("rsvp-error-toast")) {
    setFoodOptionsMessage("");
  }
}

function updateDishCount() {
  const count = dishForm.querySelectorAll('input[name="dish"]:checked').length;
  dishCount.textContent = count
    ? `${count} ${count === 1 ? "item" : "items"} selected`
    : "Nothing selected yet";
}

async function loadFoodItems() {
  try {
    const response = await fetch(`${baseUrl}food-items`, {
      method: "GET",
      credentials: "omit",
      headers: { "Accept": "application/json" },
    });
    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.error?.message || "Unable to load the menu. Please try again.");
    }
    if (!Array.isArray(result.foodItems)) {
      throw new Error("The menu response was not in the expected format.");
    }
    console.log(result.foodItems);
    const options = document.createDocumentFragment();
    result.foodItems.forEach((item, index) => {
      const label = document.createElement("label");
      label.className = "group relative flex min-h-[54px] cursor-pointer items-center gap-[9px] border-r border-b border-[#fffaf1]/25 px-[10px] py-2 font-display text-sm leading-[1.35] transition-colors hover:bg-white/7 md:min-h-[68px] md:gap-[12px] md:px-[14px]";

      const input = document.createElement("input");
      input.className = "peer sr-only";
      input.type = "checkbox";
      input.name = "dish";
      input.value = item.id;

      const number = document.createElement("span");
      number.className = "shrink-0 font-sans text-[9px] tracking-[.1em] text-gold";
      number.textContent = String(index + 1).padStart(2, "0");

      const details = document.createElement("span");
      details.className = "min-w-0 flex-1 leading-tight";

      const name = document.createElement("span");
      name.className = "block text-sm leading-tight";
      name.textContent = item.name;
      details.append(name);

      if (item.description) {
        const description = document.createElement("span");
        description.className = "mt-0.5 block font-sans text-[10px] leading-[1.35] text-[#fffaf1]/65";
        description.textContent = item.description;
        details.append(description);
      }

      const unit = document.createElement("span");
      unit.className = "mt-0.5 block font-sans text-[9px] leading-none text-[#fffaf1]/65";
      unit.textContent = "(" + item.unit + ")";
      details.append(unit);

      const marker = document.createElement("span");
      marker.className = "ml-auto grid size-[21px] shrink-0 place-items-center rounded-full border border-[#fffaf1]/50 font-sans text-sm text-transparent transition-colors peer-checked:border-gold peer-checked:bg-gold peer-checked:text-forest peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-[#fffaf1]";
      marker.setAttribute("aria-hidden", "true");
      marker.textContent = "+";

      label.append(input, number, details, marker);
      options.append(label);
    });

    foodOptions.replaceChildren(options);
    foodOptionsLoaded = true;
    setFoodOptionsMessage(result.foodItems.length
      ? ""
      : "There are no food options available right now.");
  } catch (error) {
    console.error("Unable to load food items:", error);
    setFoodOptionsMessage(error.message || "Unable to load the menu. Please try again.", true);
  }
}

if (rsvpForm && dishForm) {
  loadFoodItems();
  const updatePlusOneDetails = () => {
    const bringingPlusOne = plusOneYesRadio.checked;
    plusOneDetails.hidden = !bringingPlusOne;
    plusOneNameInput.required = bringingPlusOne;
    if (!bringingPlusOne) plusOneNameInput.value = "";
  };

  const updateAttendanceDetails = (showMessage = true) => {
    const attending = rsvpForm.querySelector('input[name="attendance"]:checked')?.value === "yes";
    guestDetails.hidden = !attending;
    bringSection.hidden = !attending;
    submitWrapper.hidden = !attending;
    contributionPrompt.hidden = !attending;
    if (showMessage) rsvpMessage.textContent = attending ? "" : "Maybe next time";

    if (!attending) {
      dishForm.reset();
      updateDishCount();
      plusOneNoRadio.checked = true;
    }
    updatePlusOneDetails();
  };

  rsvpForm.addEventListener("change", (event) => {
    if (event.target.name === "plusOneChoice") {
      updatePlusOneDetails();
      return;
    }

    if (event.target.name === "attendance") updateAttendanceDetails();
  });

  rsvpForm.addEventListener("input", (event) => {
    if (event.target instanceof HTMLInputElement && event.target.type === "text") {
      clearFoodOptionsError();
    }
  });

  rsvpForm.addEventListener("submit", submitResponse);
  dishForm.addEventListener("change", () => {
    updateDishCount();
    if (dishForm.querySelector('input[name="dish"]:checked')) {
      clearFoodOptionsError();
    }
  });
  rsvpForm.addEventListener("reset", () => {
    requestAnimationFrame(() => updateAttendanceDetails(false));
  });
  window.addEventListener("pageshow", () => updateAttendanceDetails(false));
  updateAttendanceDetails(false);
}

//START Submit RSVP Response
async function submitResponse(event) {
  event.preventDefault();
  const formData = new FormData(rsvpForm);
  const rsvp = formData.get("attendance");
  if (rsvp !== "yes" && rsvp !== "no") {
    setFoodOptionsMessage("Please choose whether you’ll be joining us.", true);
    return;
  }
  if (rsvp !== "yes") {
    setFoodOptionsMessage("Only attending RSVPs can be submitted from this page.", true);
    return;
  }
  const submittedName = formData.get("name");
  const name = typeof submittedName === "string" ? submittedName.trim() : "";
  if (!name) {
    setFoodOptionsMessage("Please enter your name.", true);
    return;
  }

  const isBringingPlusOne = plusOneYesRadio.checked;
  const submittedPlusOneName = plusOneNameInput.value.trim();
  if (isBringingPlusOne && !submittedPlusOneName) {
    setFoodOptionsMessage("Please enter your plus-one’s name.", true);
    return;
  }

  if (!foodOptionsLoaded) {
    setFoodOptionsMessage("The food menu is not available yet. Please try again in a moment.", true);
    return;
  }
  const dishInputs = dishForm.querySelectorAll('input[name="dish"]');
  const selectedDishes = dishForm.querySelectorAll('input[name="dish"]:checked');
  if (dishInputs.length > 0 && selectedDishes.length === 0) {
    setFoodOptionsMessage(dishSelectionMessage, true);
    return;
  }

  if (foodOptionsMessage.classList.contains("font-bold")) setFoodOptionsMessage("");

  const body = {
    name,
    plusOne: isBringingPlusOne,
    ...(isBringingPlusOne ? { plusOneName: submittedPlusOneName } : {}),
    items: Array.from(selectedDishes, (input) => ({
      foodItemId: input.value,
      quantity: 1,
      notes: "",
    })),
  };
  const fingerprint = JSON.stringify(body);
  if (!pendingRegistration || pendingRegistration.fingerprint !== fingerprint) {
    pendingRegistration = { requestId: crypto.randomUUID(), fingerprint };
  }

  submitButton.disabled = true;
  rsvpMessage.textContent = "Submitting your response…";

  try {
    const response = await fetch(
      `${baseUrl}registrations`,
      {
        method: "POST",
        credentials: "omit",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...body, requestId: pendingRegistration.requestId }),
      },
    );
    const result = await response.json();
    if (!response.ok) {
      throw new Error(result.error?.message || "Unable to submit your response. Please try again.");
    }

    rsvpMessage.textContent = "Thank you! Your response has been submitted.";
    pendingRegistration = null;
    window.location.href = "/thank-you";
  } catch (error) {
    console.error("Unable to submit RSVP:", error);
    rsvpMessage.textContent = "";
    setFoodOptionsMessage(error.message || "Unable to submit your response. Please try again.", true);
  } finally {
    submitButton.disabled = false;
  }
}

//END Submit RSVP Response