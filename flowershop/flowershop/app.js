(function () {
  const STORAGE_KEYS = {
    cart: "luane-cart",
    wishlist: "luane-wishlist",
    lang: "luane-lang",
    category: "luane-category"
  };

  const state = {
    cart: loadJson(STORAGE_KEYS.cart, {}),
    wishlist: new Set(loadJson(STORAGE_KEYS.wishlist, [])),
    lang: localStorage.getItem(STORAGE_KEYS.lang) || "en",
    activeCategory: localStorage.getItem(STORAGE_KEYS.category) || "all",
    query: "",
    products: [],
    visibleLimit: 8,
    matchedCount: 0,
    lastFocusedElement: null
  };

  const elements = {
    html: document.documentElement,
    cartBtn: document.querySelector(".cart-btn"),
    cartDrawer: document.querySelector(".cart-drawer"),
    cartPanel: document.querySelector(".cart-panel"),
    cartList: document.getElementById("cartList"),
    cartEmpty: document.getElementById("cartEmpty"),
    cartSubtotal: document.getElementById("cartSubtotal"),
    cartCount: document.querySelector(".cart-count"),
    checkoutBtn: document.getElementById("checkoutBtn"),
    orderModal: document.getElementById("orderModal"),
    orderForm: document.getElementById("orderForm"),
    orderFormError: document.getElementById("orderFormError"),
    submitOrderBtn: document.getElementById("submitOrderBtn"),
    orderSummary: document.getElementById("orderSummary"),
    searchInput: document.getElementById("catalogSearch"),
    searchBtn: document.querySelector(".search-btn"),
    loadMoreBtn: document.getElementById("loadMoreBtn"),
    catCards: Array.from(document.querySelectorAll(".cat-card[data-catalog-filter]")),
    pills: Array.from(document.querySelectorAll(".pill")),
    cards: Array.from(document.querySelectorAll(".flower-card")),
    toastStack: document.getElementById("toastStack"),
    langEn: document.querySelector(".lang-en"),
    langKa: document.querySelector(".lang-ka")
  };

  init();

  function init() {
    hydrateProducts();
    bindCatalogActions();
    bindCartInteractions();
    bindWishlistInteractions();
    bindSearchAndFilters();
    bindKeyboardShortcuts();
    bindOrderModal();
    bindCategoryCards();
    bindLoadMore();
    bindHoverGrowEffects();
    setLanguage(state.lang, false);
    setCategory(state.activeCategory, false);
    renderCatalog();
    renderCart();
    hydrateWishlistUI();
    animateOnScroll();
  }

  function hydrateProducts() {
    state.products = elements.cards.map((card, index) => {
      const id = card.dataset.id || `flower-${index + 1}`;
      const nameEl = card.querySelector(".card-info h3");
      const descEl = card.querySelector(".card-info p");
      const catEl = card.querySelector(".ccat");
      const priceEl = card.querySelector(".price");
      const imageEl = card.querySelector("img");
      const category = normalize(catEl?.getAttribute("data-en") || catEl?.textContent || "all");
      const price = parsePrice(priceEl?.textContent || "0");

      card.dataset.id = id;
      card.dataset.category = category;

      if (imageEl) {
        imageEl.loading = imageEl.closest(".hero") ? "eager" : "lazy";
        imageEl.decoding = "async";
      }

      return {
        id,
        card,
        category,
        price,
        name: {
          en: nameEl?.getAttribute("data-en") || nameEl?.textContent?.trim() || "Flower",
          ka: nameEl?.getAttribute("data-ka") || nameEl?.textContent?.trim() || "Flower"
        },
        description: {
          en: descEl?.getAttribute("data-en") || descEl?.textContent?.trim() || "",
          ka: descEl?.getAttribute("data-ka") || descEl?.textContent?.trim() || ""
        }
      };
    });
  }

  function bindCatalogActions() {
    elements.cards.forEach((card) => {
      const id = card.dataset.id;
      const addButtons = card.querySelectorAll(".quick-add, .cadd-btn");

      addButtons.forEach((button) => {
        button.addEventListener("click", () => {
          addToCart(id, 1);
          pulseCart();
          showToast(t("Added to cart", "დაემატა კალათაში"));
        });
      });
    });
  }

  function bindCartInteractions() {
    elements.cartBtn?.addEventListener("click", openCart);

    elements.cartDrawer?.addEventListener("click", (event) => {
      const target = event.target;
      if (!(target instanceof HTMLElement)) {
        return;
      }

      if (target.dataset.cartClose === "true") {
        closeCart();
      }

      if (target.matches("[data-action='inc']")) {
        const id = target.dataset.id;
        if (id) {
          addToCart(id, 1);
        }
      }

      if (target.matches("[data-action='dec']")) {
        const id = target.dataset.id;
        if (id) {
          addToCart(id, -1);
        }
      }

      if (target.matches("[data-action='remove']")) {
        const id = target.dataset.id;
        if (id) {
          delete state.cart[id];
          persistCart();
          renderCart();
          showToast(t("Removed from cart", "წაიშალა კალათიდან"));
        }
      }
    });

    elements.checkoutBtn?.addEventListener("click", () => {
      const itemCount = cartCount();
      if (!itemCount) {
        showToast(t("Your cart is empty", "კალათა ცარიელია"), "warn");
        return;
      }
      closeCart();
      openOrderModal();
    });
  }

  function bindWishlistInteractions() {
    elements.cards.forEach((card) => {
      const id = card.dataset.id;
      const button = card.querySelector(".wish-btn");
      if (!button || !id) {
        return;
      }

      button.setAttribute("type", "button");
      button.setAttribute("aria-label", t("Toggle wishlist", "რჩეულებში დამატება"));
      button.addEventListener("click", () => {
        if (state.wishlist.has(id)) {
          state.wishlist.delete(id);
          showToast(t("Removed from wishlist", "წაიშალა რჩეულებიდან"));
        } else {
          state.wishlist.add(id);
          showToast(t("Added to wishlist", "დაემატა რჩეულებში"), "success");
        }
        persistWishlist();
        hydrateWishlistUI();
      });
    });
  }

  function bindSearchAndFilters() {
    const updateQuery = debounce(() => {
      state.query = (elements.searchInput?.value || "").trim().toLowerCase();
      state.visibleLimit = 8;
      renderCatalog();
    }, 160);

    elements.searchInput?.addEventListener("input", updateQuery);
    elements.searchBtn?.addEventListener("click", () => {
      state.query = (elements.searchInput?.value || "").trim().toLowerCase();
      state.visibleLimit = 8;
      renderCatalog();
      elements.searchInput?.focus();
    });

    elements.pills.forEach((pill) => {
      pill.addEventListener("click", () => {
        setCategory(pill.dataset.filter || "all", true);
      });
    });
  }

  function bindKeyboardShortcuts() {
    document.addEventListener("keydown", (event) => {
      if (event.key === "Tab" && elements.orderModal?.classList.contains("open")) {
        trapFocusInModal(event);
      }

      if (event.key === "Escape") {
        closeOrderModal();
        closeCart();
      }

      const target = event.target;
      const typing =
        target instanceof HTMLElement &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);

      if (!typing && event.key.toLowerCase() === "c") {
        openCart();
      }

      if (!typing && event.key === "/") {
        event.preventDefault();
        elements.searchInput?.focus();
      }
    });
  }

  function bindOrderModal() {
    elements.orderModal?.addEventListener("click", (event) => {
      const target = event.target;
      if (!(target instanceof HTMLElement)) {
        return;
      }

      if (target.dataset.orderClose === "true") {
        closeOrderModal();
      }
    });

    elements.orderForm?.addEventListener("submit", async (event) => {
      event.preventDefault();

      const form = event.currentTarget;
      if (!(form instanceof HTMLFormElement)) {
        return;
      }

      const data = new FormData(form);
      const name = String(data.get("customerName") || "").trim();
      const email = String(data.get("customerEmail") || "").trim();
      const phone = String(data.get("customerPhone") || "").trim();
      const address = String(data.get("customerAddress") || "").trim();

      const validation = validateOrderForm({ name, email, phone, address });
      if (validation) {
        if (elements.orderFormError) {
          elements.orderFormError.textContent = validation;
        }
        return;
      }

      if (elements.orderFormError) {
        elements.orderFormError.textContent = "";
      }

      elements.submitOrderBtn?.classList.add("loading");
      if (elements.submitOrderBtn) {
        elements.submitOrderBtn.disabled = true;
        elements.submitOrderBtn.textContent = t("Placing order...", "შეკვეთა იგზავნება...");
      }

      await delay(1200);

      state.cart = {};
      persistCart();
      renderCart();

      if (elements.submitOrderBtn) {
        elements.submitOrderBtn.disabled = false;
        elements.submitOrderBtn.classList.remove("loading");
      }

      form.reset();
      closeOrderModal();
      closeCart();
      syncLocalizedNodes();
      showToast(t("Order placed successfully", "შეკვეთა წარმატებით განთავსდა"), "success");
    });

    elements.orderForm?.querySelectorAll("input[required]").forEach((field) => {
      field.addEventListener("blur", () => validateOrderField(field));
      field.addEventListener("input", () => validateOrderField(field));
    });
  }

  function bindCategoryCards() {
    elements.catCards.forEach((card) => {
      const applyFilter = () => {
        const filter = card.dataset.catalogFilter || "all";
        state.query = "";
        if (elements.searchInput) {
          elements.searchInput.value = "";
        }
        setCategory(filter, true);
        document.querySelector(".catalog")?.scrollIntoView({ behavior: "smooth", block: "start" });
      };

      card.addEventListener("click", applyFilter);
      card.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          applyFilter();
        }
      });
    });
  }

  function bindLoadMore() {
    elements.loadMoreBtn?.addEventListener("click", () => {
      if (state.visibleLimit < state.matchedCount) {
        state.visibleLimit = state.matchedCount;
      } else {
        state.visibleLimit = 8;
        document.querySelector(".catalog")?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
      renderCatalog();
    });
  }

  function bindHoverGrowEffects() {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }

    const targets = document.querySelectorAll(".promise-card, .testi-card, .cat-card");
    targets.forEach((target) => {
      if (!(target instanceof HTMLElement)) {
        return;
      }

      target.classList.add("grow-target");

      target.addEventListener("pointerenter", () => {
        target.classList.add("is-hovered");
      });

      target.addEventListener("pointermove", (event) => {
        const rect = target.getBoundingClientRect();
        const relativeX = (event.clientX - rect.left) / rect.width;
        const relativeY = (event.clientY - rect.top) / rect.height;
        const rotateY = (relativeX - 0.5) * 6;
        const rotateX = (0.5 - relativeY) * 6;
        target.style.transform = `scale(1.04) rotateX(${rotateX.toFixed(2)}deg) rotateY(${rotateY.toFixed(2)}deg)`;
      });

      target.addEventListener("pointerleave", () => {
        target.classList.remove("is-hovered");
        target.style.transform = "";
      });
    });
  }

  function openOrderModal() {
    if (!elements.orderModal) {
      return;
    }

    state.lastFocusedElement = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    elements.orderModal.classList.add("open");
    elements.orderModal.setAttribute("aria-hidden", "false");
    document.body.classList.add("cart-open");
    elements.orderFormError && (elements.orderFormError.textContent = "");
    updateOrderSummary();

    window.setTimeout(() => {
      const firstInput = elements.orderForm?.querySelector("input");
      firstInput instanceof HTMLElement && firstInput.focus();
    }, 40);
  }

  function closeOrderModal() {
    if (!elements.orderModal) {
      return;
    }

    elements.orderModal.classList.remove("open");
    elements.orderModal.setAttribute("aria-hidden", "true");
    if (!elements.cartDrawer?.classList.contains("open")) {
      document.body.classList.remove("cart-open");
    }
    if (elements.orderFormError) {
      elements.orderFormError.textContent = "";
    }

    if (state.lastFocusedElement instanceof HTMLElement) {
      state.lastFocusedElement.focus();
    }
  }

  function validateOrderForm(values) {
    if (!values.name || values.name.length < 2) {
      return t("Please enter your full name", "გთხოვთ შეიყვანოთ სრული სახელი");
    }

    const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email);
    if (!emailOk) {
      return t("Please enter a valid email", "გთხოვთ შეიყვანოთ სწორი ელფოსტა");
    }

    const phoneOk = /^[+]?[-()\s0-9]{7,}$/.test(values.phone);
    if (!phoneOk) {
      return t("Please enter a valid phone number", "გთხოვთ შეიყვანოთ სწორი ტელეფონის ნომერი");
    }

    if (!values.address || values.address.length < 5) {
      return t("Please enter your delivery address", "გთხოვთ შეიყვანოთ მიტანის მისამართი");
    }

    return "";
  }

  function validateOrderField(field) {
    if (!(field instanceof HTMLInputElement)) {
      return;
    }

    const value = field.value.trim();
    let error = "";

    if (field.name === "customerName" && value.length > 0 && value.length < 2) {
      error = t("Name is too short", "სახელი ძალიან მოკლეა");
    }

    if (field.name === "customerEmail" && value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      error = t("Invalid email format", "ელფოსტის ფორმატი არასწორია");
    }

    if (field.name === "customerPhone" && value && !/^[+]?[-()\s0-9]{7,}$/.test(value)) {
      error = t("Invalid phone number", "ტელეფონის ნომერი არასწორია");
    }

    if (field.name === "customerAddress" && value.length > 0 && value.length < 5) {
      error = t("Address is too short", "მისამართი ძალიან მოკლეა");
    }

    field.classList.toggle("invalid", Boolean(error));
    if (elements.orderFormError) {
      elements.orderFormError.textContent = error;
    }

    return !error;
  }

  function setCategory(category, persist) {
    state.activeCategory = category;
    state.visibleLimit = 8;
    elements.pills.forEach((pill) => {
      const active = (pill.dataset.filter || "all") === category;
      pill.classList.toggle("active", active);
    });

    if (persist) {
      localStorage.setItem(STORAGE_KEYS.category, category);
    }

    renderCatalog();
  }

  function renderCatalog() {
    const normalizedQuery = state.query.toLowerCase();
    const matched = [];

    state.products.forEach((product) => {
      const matchesCategory = state.activeCategory === "all" || product.category === state.activeCategory;
      const searchBody = `${product.name.en} ${product.name.ka} ${product.description.en} ${product.description.ka} ${product.category}`.toLowerCase();
      const matchesQuery = !normalizedQuery || searchBody.includes(normalizedQuery);
      const isMatch = matchesCategory && matchesQuery;
      if (isMatch) {
        matched.push(product);
      }

      product.card.classList.toggle("hidden-card", !isMatch);
    });

    matched.forEach((product, index) => {
      const visibleByLimit = index < state.visibleLimit;
      product.card.classList.toggle("hidden-card", !visibleByLimit);
    });

    state.matchedCount = matched.length;
    updateLoadMoreButton();
    toggleEmptyState(matched.length === 0);
  }

  function toggleEmptyState(show) {
    let emptyState = document.querySelector(".catalog-empty-state");
    if (!emptyState) {
      emptyState = document.createElement("div");
      emptyState.className = "catalog-empty-state";
      emptyState.innerHTML = `
        <p data-en="No flowers matched your search." data-ka="ძებნას შესაბამისი ყვავილი ვერ მოიძებნა.">No flowers matched your search.</p>
        <button type="button" class="reset-filters-btn" data-en="Reset Filters" data-ka="ფილტრების განულება">Reset Filters</button>
      `;
      document.querySelector(".catalog")?.appendChild(emptyState);
      const resetBtn = emptyState.querySelector(".reset-filters-btn");
      resetBtn?.addEventListener("click", () => {
        state.query = "";
        if (elements.searchInput) {
          elements.searchInput.value = "";
        }
        setCategory("all", true);
        renderCatalog();
      });
    }

    emptyState.classList.toggle("show", show);
    syncLocalizedNodes();
  }

  function addToCart(id, quantity) {
    const current = state.cart[id] || 0;
    const next = current + quantity;
    if (next <= 0) {
      delete state.cart[id];
    } else {
      state.cart[id] = next;
    }
    persistCart();
    renderCart();
  }

  function renderCart() {
    const items = Object.entries(state.cart)
      .map(([id, quantity]) => {
        const product = state.products.find((entry) => entry.id === id);
        return product ? { product, quantity } : null;
      })
      .filter(Boolean);

    if (!elements.cartList || !elements.cartEmpty || !elements.cartSubtotal || !elements.cartCount) {
      return;
    }

    elements.cartCount.textContent = String(cartCount());

    if (items.length === 0) {
      elements.cartList.innerHTML = "";
      elements.cartEmpty.classList.add("show");
      elements.cartSubtotal.textContent = formatEuro(0);
      updateOrderSummary();
      return;
    }

    elements.cartEmpty.classList.remove("show");
    let subtotal = 0;

    elements.cartList.innerHTML = items
      .map(({ product, quantity }) => {
        const total = product.price * quantity;
        subtotal += total;
        const name = state.lang === "ka" ? product.name.ka : product.name.en;

        return `
          <article class="cart-item">
            <div class="cart-item-main">
              <h4>${escapeHtml(name)}</h4>
              <p>${formatEuro(product.price)} × ${quantity}</p>
            </div>
            <div class="cart-item-actions">
              <button type="button" data-action="dec" data-id="${product.id}" aria-label="Decrease quantity">−</button>
              <span>${quantity}</span>
              <button type="button" data-action="inc" data-id="${product.id}" aria-label="Increase quantity">+</button>
              <button type="button" data-action="remove" data-id="${product.id}" class="remove-line">${t("Remove", "წაშლა")}</button>
            </div>
          </article>
        `;
      })
      .join("");

    elements.cartSubtotal.textContent = formatEuro(subtotal);
    updateOrderSummary();
  }

  function hydrateWishlistUI() {
    elements.cards.forEach((card) => {
      const id = card.dataset.id;
      const button = card.querySelector(".wish-btn");
      if (!button || !id) {
        return;
      }

      const active = state.wishlist.has(id);
      button.classList.toggle("active", active);
      button.textContent = active ? "❤" : "♡";
    });
  }

  function openCart() {
    if (!elements.cartDrawer) {
      return;
    }

    elements.cartDrawer.classList.add("open");
    elements.cartDrawer.setAttribute("aria-hidden", "false");
    document.body.classList.add("cart-open");
  }

  function closeCart() {
    if (!elements.cartDrawer) {
      return;
    }

    elements.cartDrawer.classList.remove("open");
    elements.cartDrawer.setAttribute("aria-hidden", "true");
    if (!elements.orderModal?.classList.contains("open")) {
      document.body.classList.remove("cart-open");
    }
  }

  function pulseCart() {
    elements.cartBtn?.classList.add("pulse");
    window.setTimeout(() => elements.cartBtn?.classList.remove("pulse"), 380);
  }

  function setLanguage(lang, persist = true) {
    state.lang = lang === "ka" ? "ka" : "en";
    elements.html.setAttribute("data-lang", state.lang);

    if (persist) {
      localStorage.setItem(STORAGE_KEYS.lang, state.lang);
    }

    syncLocalizedNodes();

    if (elements.langEn && elements.langKa) {
      elements.langEn.classList.toggle("is-active", state.lang === "en");
      elements.langKa.classList.toggle("is-active", state.lang === "ka");
    }

    if (elements.submitOrderBtn) {
      elements.submitOrderBtn.textContent = t("Confirm Order", "შეკვეთის დადასტურება");
    }

    renderCart();
    updateLoadMoreButton();
    updateOrderSummary();
  }

  function syncLocalizedNodes() {
    document.querySelectorAll("[data-en]").forEach((el) => {
      const value = el.getAttribute(`data-${state.lang}`);
      if (value !== null) {
        el.textContent = value;
      }
    });

    document.querySelectorAll("[data-en-placeholder]").forEach((el) => {
      const value = el.getAttribute(`data-${state.lang}-placeholder`);
      if (value !== null && el instanceof HTMLInputElement) {
        el.placeholder = value;
      }
    });
  }

  function updateLoadMoreButton() {
    if (!elements.loadMoreBtn) {
      return;
    }

    const hiddenCount = Math.max(state.matchedCount - state.visibleLimit, 0);
    if (state.matchedCount <= 8) {
      elements.loadMoreBtn.style.display = "none";
      return;
    }

    elements.loadMoreBtn.style.display = "inline-block";
    if (hiddenCount > 0) {
      elements.loadMoreBtn.classList.remove("is-compact");
      elements.loadMoreBtn.textContent = t(`Discover ${hiddenCount} More Flowers ↓`, `${hiddenCount} ყვავილის დამატება ↓`);
    } else {
      elements.loadMoreBtn.classList.add("is-compact");
      elements.loadMoreBtn.textContent = t("Show Less ↑", "ნაკლების ჩვენება ↑");
    }
  }

  function updateOrderSummary() {
    if (!elements.orderSummary) {
      return;
    }

    const items = Object.values(state.cart).reduce((sum, qty) => sum + qty, 0);
    const subtotal = Object.entries(state.cart).reduce((sum, [id, qty]) => {
      const product = state.products.find((entry) => entry.id === id);
      return sum + (product ? product.price * qty : 0);
    }, 0);

    const itemWord = state.lang === "ka" ? "ერთეული" : "items";
    elements.orderSummary.textContent = `${items} ${itemWord} · ${formatEuro(subtotal)}`;
  }

  function trapFocusInModal(event) {
    if (!(elements.orderModal?.classList.contains("open") && elements.orderModal)) {
      return;
    }

    const focusable = elements.orderModal.querySelectorAll(
      "button, input, textarea, select, [href], [tabindex]:not([tabindex='-1'])"
    );

    if (!focusable.length) {
      return;
    }

    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = document.activeElement;

    if (event.shiftKey && active === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function showToast(message, tone) {
    if (!elements.toastStack) {
      return;
    }

    const toast = document.createElement("div");
    toast.className = `toast ${tone || "info"}`;
    toast.textContent = message;
    elements.toastStack.appendChild(toast);

    window.setTimeout(() => {
      toast.classList.add("out");
      window.setTimeout(() => toast.remove(), 260);
    }, 2800);
  }

  function animateOnScroll() {
    if (!("IntersectionObserver" in window)) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-revealed");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.15 }
    );

    document.querySelectorAll(".promise-card, .testi-card, .cat-card").forEach((item) => {
      item.classList.add("reveal");
      observer.observe(item);
    });
  }

  function cartCount() {
    return Object.values(state.cart).reduce((sum, qty) => sum + qty, 0);
  }

  function persistCart() {
    localStorage.setItem(STORAGE_KEYS.cart, JSON.stringify(state.cart));
  }

  function persistWishlist() {
    localStorage.setItem(STORAGE_KEYS.wishlist, JSON.stringify(Array.from(state.wishlist)));
  }

  function t(en, ka) {
    return state.lang === "ka" ? ka : en;
  }

  function formatEuro(value) {
    return `€${Number(value).toFixed(2)}`;
  }

  function parsePrice(raw) {
    return Number((raw || "").replace(/[^0-9.]/g, "")) || 0;
  }

  function normalize(text) {
    return String(text || "")
      .toLowerCase()
      .replace(/[^a-z\s]/g, "")
      .trim();
  }

  function loadJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function debounce(callback, wait) {
    let timeout;
    return function debounced() {
      clearTimeout(timeout);
      timeout = window.setTimeout(callback, wait);
    };
  }

  function delay(ms) {
    return new Promise((resolve) => {
      window.setTimeout(resolve, ms);
    });
  }

  function escapeHtml(text) {
    return String(text)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }

  window.toggleLang = function toggleLang() {
    setLanguage(state.lang === "en" ? "ka" : "en");
  };
})();
