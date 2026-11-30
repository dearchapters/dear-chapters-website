// DEAR CHAPTERS: WEBSITE INTERACTIONS

document.addEventListener("DOMContentLoaded", () => {

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // MOBILE NAVIGATION
  const menuToggle = document.querySelector(".menu-toggle");
  const mainNav = document.querySelector(".main-nav");

  const closeNav = () => {
    if (!mainNav || !menuToggle) return;
    mainNav.classList.remove("open");
    menuToggle.setAttribute("aria-expanded", "false");
  };

  if (menuToggle && mainNav) {
    menuToggle.setAttribute("aria-expanded", "false");
    menuToggle.setAttribute("aria-controls", "main-nav");
    mainNav.id = mainNav.id || "main-nav";

    menuToggle.addEventListener("click", () => {
      const isOpen = mainNav.classList.toggle("open");
      menuToggle.setAttribute("aria-expanded", String(isOpen));
    });

    mainNav.querySelectorAll("a").forEach(link => link.addEventListener("click", closeNav));
    document.addEventListener("keydown", e => { if (e.key === "Escape") closeNav(); });
    window.addEventListener("resize", () => { if (window.innerWidth > 760) closeNav(); });
  }

  // FAQ: KEEP ONE ANSWER OPEN AT A TIME
  const faqItems = document.querySelectorAll(".faq-list details");
  faqItems.forEach(item => {
    item.addEventListener("toggle", () => {
      if (item.open) {
        faqItems.forEach(other => { if (other !== item) other.open = false; });
      }
    });
  });

  // A CLOSER LOOK: ARROWS, MOUSE DRAGGING, KEYBOARD
  const gallery = document.querySelector(".inside-gallery");
  const prevBtn = document.querySelector(".gallery-prev");
  const nextBtn = document.querySelector(".gallery-next");

  if (gallery) {
    gallery.setAttribute("tabindex", "0");
    gallery.setAttribute("role", "region");
    gallery.setAttribute("aria-label", "Planner sections. Use the arrow keys to scroll.");

    const step = () => {
      const item = gallery.querySelector(".inside-item");
      if (!item) return 300;
      const gap = parseFloat(getComputedStyle(gallery).columnGap || getComputedStyle(gallery).gap) || 0;
      return item.getBoundingClientRect().width + gap;
    };

    const scrollByStep = dir => {
      gallery.scrollBy({ left: dir * step(), behavior: reduceMotion ? "auto" : "smooth" });
    };

    const updateArrows = () => {
      if (!prevBtn || !nextBtn) return;
      const max = gallery.scrollWidth - gallery.clientWidth - 2;
      prevBtn.disabled = gallery.scrollLeft <= 2;
      nextBtn.disabled = gallery.scrollLeft >= max;
    };

    if (prevBtn) prevBtn.addEventListener("click", () => scrollByStep(-1));
    if (nextBtn) nextBtn.addEventListener("click", () => scrollByStep(1));
    gallery.addEventListener("scroll", () => window.requestAnimationFrame(updateArrows), { passive: true });
    window.addEventListener("resize", updateArrows);
    updateArrows();

    gallery.addEventListener("keydown", e => {
      if (e.key === "ArrowRight") { e.preventDefault(); scrollByStep(1); }
      if (e.key === "ArrowLeft") { e.preventDefault(); scrollByStep(-1); }
    });

    let isDragging = false;
    let moved = false;
    let startX = 0;
    let startScrollLeft = 0;

    gallery.addEventListener("pointerdown", e => {
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      isDragging = true;
      moved = false;
      startX = e.clientX;
      startScrollLeft = gallery.scrollLeft;
      gallery.classList.add("is-dragging");
    });

    window.addEventListener("pointermove", e => {
      if (!isDragging) return;
      const distance = e.clientX - startX;
      if (Math.abs(distance) > 3) moved = true;
      gallery.scrollLeft = startScrollLeft - distance;
    });

    const endDrag = () => {
      if (!isDragging) return;
      isDragging = false;
      gallery.classList.remove("is-dragging");
    };
    window.addEventListener("pointerup", endDrag);
    window.addEventListener("pointercancel", endDrag);
  }

  // SCROLL REVEAL (skipped for reduced motion)
  const revealTargets = document.querySelectorAll(
    ".section-topline, .section-title-row, .edition-card, .inside-gallery, .details-list > div, .newhere-card, .price-card, .how-grid article, .story-image, .story-copy, .faq-layout, .ed-card, .ed-strip, .ed-purchase, .ed-other"
  );

  if ("IntersectionObserver" in window && !reduceMotion) {
    const io = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -40px 0px" });

    revealTargets.forEach((el, i) => {
      el.classList.add("reveal");
      if (el.classList.contains("edition-card") || el.classList.contains("newhere-card") || el.classList.contains("ed-card") || el.classList.contains("ed-other")) {
        el.style.transitionDelay = `${(i % 4) * 90}ms`;
      }
      io.observe(el);
    });
  }

  // STICKY MOBILE BUY BAR: show after the hero, hide while pricing is on screen
  const buyBar = document.querySelector(".buy-bar");
  const hero = document.querySelector(".hero");
  const pricing = document.querySelector("#subscribe");

  if (buyBar && hero && "IntersectionObserver" in window) {
    let heroGone = false;
    let pricingVisible = false;
    const update = () => buyBar.classList.toggle("is-visible", heroGone && !pricingVisible);

    new IntersectionObserver(([e]) => { heroGone = !e.isIntersecting; update(); }, { threshold: 0 }).observe(hero);
    if (pricing) new IntersectionObserver(([e]) => { pricingVisible = e.isIntersecting; update(); }, { threshold: 0.05 }).observe(pricing);
  }

  // SUBSCRIBE FORM: saves signups to the Supabase `subscribers` table.
  // Fill in the two values below after following supabase/SETUP.md.
  // The anon key is safe to publish: the database only lets visitors add a signup, never read the list.
  const SUBSCRIBE_CONFIG = {
    supabaseUrl: "https://jnefsvstpljbrrdrffhb.supabase.co",
    supabaseAnonKey: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImpuZWZzdnN0cGxqYnJyZHJmZmhiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU0MDQ1OTIsImV4cCI6MjExMDk4MDU5Mn0.7JlOl2UveYvfXFAkiZwPq4IaG9kpAwJxzKptvAgt3Io"
  };

  const subForm = document.querySelector("#subscribe-form");

  if (subForm) {
    const statusEl = subForm.querySelector(".subscribe-status");
    const submitBtn = subForm.querySelector("button[type='submit']");
    const say = (msg, kind) => {
      statusEl.textContent = msg;
      statusEl.className = "subscribe-status" + (kind ? " is-" + kind : "");
    };

    subForm.addEventListener("submit", async (e) => {
      e.preventDefault();

      const data = new FormData(subForm);
      if (data.get("company")) { say("Thank you! You are on the list.", "ok"); return; } // spam trap

      const email = String(data.get("email") || "").trim().toLowerCase();
      const name = String(data.get("name") || "").trim();
      const wantsLaunch = data.get("wants_launch") === "on";
      const wantsLetter = data.get("wants_love_letter") === "on";

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { say("Please enter a valid email address.", "error"); return; }
      if (!wantsLaunch && !wantsLetter) { say("Please choose at least one thing to receive.", "error"); return; }

      const { supabaseUrl, supabaseAnonKey } = SUBSCRIBE_CONFIG;

      // Not connected yet: fall back to a pre-filled email so no signup is lost.
      if (!supabaseUrl || !supabaseAnonKey) {
        const lines = [
          "Please add me to the Dear Chapters list.", "",
          "Name: " + (name || "-"),
          "Email: " + email,
          "Planner launch updates: " + (wantsLaunch ? "yes" : "no"),
          "Weekly love letter: " + (wantsLetter ? "yes" : "no")
        ];
        window.location.href = "mailto:dearchapters.co@gmail.com?subject=" +
          encodeURIComponent("Join the Dear Chapters list") + "&body=" + encodeURIComponent(lines.join("\n"));
        say("Opening your email app. Please press send to join the list.", "ok");
        return;
      }

      submitBtn.disabled = true;
      say("Adding you to the list...", "");

      try {
        const res = await fetch(supabaseUrl.replace(/\/$/, "") + "/rest/v1/subscribers", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "apikey": supabaseAnonKey,
            // older "anon" keys (start with eyJ) are also sent as a bearer token; newer "publishable" keys are not
            ...(supabaseAnonKey.startsWith("eyJ") ? { "Authorization": "Bearer " + supabaseAnonKey } : {}),
            "Prefer": "return=minimal"
          },
          body: JSON.stringify({
            email,
            name: name || null,
            wants_launch: wantsLaunch,
            wants_love_letter: wantsLetter,
            source: location.pathname.split("/").pop() || "index.html"
          })
        });

        if (res.ok) {
          subForm.reset();
          subForm.querySelectorAll("input[type='checkbox']").forEach(c => { c.checked = true; });
          say("Thank you! You are on the list. We will be in touch soon.", "ok");
        } else if (res.status === 409) {
          say("Lovely, you are already on the list.", "ok");
        } else {
          say("Something went wrong. Please try again, or email dearchapters.co@gmail.com.", "error");
        }
      } catch (err) {
        say("We could not connect. Please try again in a moment.", "error");
      } finally {
        submitBtn.disabled = false;
      }
    });
  }

  // CHECKOUT + FREE TRIAL
  // Payments stay switched off for visitors until CHECKOUT.live is true.
  // To test the real flow privately first, open the site with ?preview=1 on the end of the address.
  const CHECKOUT = { live: false };
  const qs = new URLSearchParams(location.search);
  const previewMode = qs.get("preview") === "1";
  const checkoutOn = CHECKOUT.live || previewMode;
  const fnUrl = SUBSCRIBE_CONFIG.supabaseUrl.replace(/\/$/, "") + "/functions/v1";
  const ARROW = '<svg class="arr" viewBox="0 0 20 12" aria-hidden="true"><path d="M1 6h17M13 1l5 5-5 5"/></svg>';
  const EDITIONS = ["og", "minimalist", "coquette", "luxury"];

  const dialog = document.querySelector("#checkout-dialog");
  const cform = document.querySelector("#checkout-form");

  if (dialog && cform) {
    const el = (id) => document.querySelector("#" + id);
    const cstatus = el("checkout-status");
    const csubmit = el("checkout-submit");
    let mode = "full";

    const say = (msg, kind) => { cstatus.textContent = msg; cstatus.className = "subscribe-status" + (kind ? " is-" + kind : ""); };

    const openCheckout = (which, edition) => {
      mode = which;
      cform.reset();
      say("", "");
      csubmit.disabled = false;
      const full = which === "full";
      el("checkout-kicker").textContent = full ? "THE FULL EDITION" : "THE TRIAL EDITION";
      el("checkout-title").textContent = full ? "Choose your edition" : "Try Dear Chapters, free";
      el("checkout-lead").textContent = full
        ? "RM59.90 for one edition. All four have the same pages and features; only the look is different."
        : "Pick the look you like and we will email you a personal link to the free Trial Edition (December 2026 to January 2027).";
      el("edition-picker").hidden = false;
      el("email-hint").textContent = full ? "Your planner link will be sent here after payment." : "";
      el("join-row").hidden = full;
      csubmit.innerHTML = (full ? "Pay RM59.90 securely " : "Email me the trial ") + ARROW;
      el("checkout-fine").textContent = full
        ? "You will be taken to Bayarcash to pay securely by online banking. Your planner is emailed to you automatically once the payment is confirmed."
        : "No payment needed. You can unsubscribe from emails at any time.";
      if (edition) {
        const r = cform.querySelector('input[name="edition"][value="' + edition + '"]');
        if (r) r.checked = true;
      }
      if (typeof dialog.showModal === "function") dialog.showModal(); else dialog.setAttribute("open", "");
    };

    dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close(); });
    cform.querySelector("[data-close]").addEventListener("click", () => dialog.close());

    cform.addEventListener("submit", async (e) => {
      e.preventDefault();
      const data = new FormData(cform);
      const name = String(data.get("name") || "").trim();
      const email = String(data.get("email") || "").trim().toLowerCase();
      const edition = String(data.get("edition") || "");

      if (!EDITIONS.includes(edition)) { say("Please choose one edition.", "error"); return; }
      if (!name) { say("Please enter your name.", "error"); return; }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { say("Please enter a valid email address.", "error"); return; }

      csubmit.disabled = true;
      say(mode === "full" ? "Taking you to the secure payment page..." : "Sending your trial...", "");

      try {
        const res = await fetch(fnUrl + (mode === "full" ? "/create-checkout" : "/request-trial"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(mode === "full"
            ? { name, email, edition }
            : { name, email, edition, join_list: data.get("join_list") === "on", company: data.get("company") || "" })
        });
        const out = await res.json().catch(() => ({}));
        if (!res.ok) { say(out.error || "Something went wrong. Please try again.", "error"); csubmit.disabled = false; return; }

        if (mode === "full") {
          if (out.url) { window.location.href = out.url; return; }
          say("We could not start the payment. Please try again.", "error");
          csubmit.disabled = false;
        } else {
          say("Thank you! Your trial is on its way. Please check your inbox, and your spam folder too.", "ok");
        }
      } catch (err) {
        say("We could not connect. Please try again in a moment.", "error");
        csubmit.disabled = false;
      }
    });

    if (checkoutOn) {
      document.querySelectorAll("[data-checkout]").forEach((btn) => {
        const which = btn.dataset.checkout;
        btn.disabled = false;
        btn.classList.remove("is-soon");
        btn.innerHTML = (which === "full" ? "Choose your edition " : "Get the free trial ") + ARROW;
        btn.addEventListener("click", () => openCheckout(which));
      });

      const want = qs.get("buy");
      if (EDITIONS.includes(want)) openCheckout("full", want);
    }
  }

  // Edition pages: send the button to the checkout on the home page once payments are on
  if (checkoutOn) {
    document.querySelectorAll("[data-buy-edition]").forEach((a) => {
      a.href = "index.html?buy=" + a.dataset.buyEdition + (previewMode ? "&preview=1" : "");
      a.innerHTML = "Buy this edition " + ARROW;
    });
  }

  // MISSING IMAGES: show a soft placeholder instead of a broken icon
  document.querySelectorAll("img").forEach(img => {
    const mark = () => img.classList.add("img-missing");
    if (img.complete && img.naturalWidth === 0 && img.getAttribute("src")) mark();
    img.addEventListener("error", mark);
  });

});
