    const btn = document.getElementById("themeToggle");
    const setTheme = (dark) => {
      document.body.style.setProperty(
        "--bg",
        dark ? "var(--bg-dark)" : "var(--bg-light)"
      );
      document.body.style.setProperty(
        "--text",
        dark ? "var(--text-dark)" : "var(--text-light)"
      );
      document.body.style.setProperty(
        "--card",
        dark ? "var(--card-dark)" : "var(--card-light)"
      );
      document.body.style.setProperty(
        "--border",
        dark ? "var(--border-dark)" : "var(--border-light)"
      );
      btn.textContent = dark ? "☀️ Light" : "🌙 Dark";
      localStorage.setItem("theme", dark ? "dark" : "light");
    };
    // Init
    const saved = localStorage.getItem("theme");
    setTheme(saved === "dark");
    btn.addEventListener("click", () => {
      const dark =
        document.body.style.getPropertyValue("--bg") === "var(--bg-light)";
      setTheme(dark);
    });
    document.getElementById("contactForm").addEventListener("submit", function (e) {
      e.preventDefault(); // Prevent default form submission

      // Show spinner
      const spinner = document.getElementById("spinner");
      spinner.style.display = "block";

      const name = e.target.name.value;
      const email = "contact@jw-backup.org"; // Email to send to
      const message = e.target.message.value;

      // Create the mailto link
      const subject = `Contact from ${name}`;
      const body = `Hello Felix,\n\n${message}\n\nBest regards,\n${name}`;
      const mailtoLink = `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

      // Open mailto link
      window.location.href = mailtoLink;

      setTimeout(() => {
        const formResponse = document.getElementById("formResponse");
        formResponse.style.display = "block";
        formResponse.style.opacity = 1;
        formResponse.innerText =
          "Thank you for your message! Your email client has opened to send it.";
      }, 500);
    });

    window.addEventListener("load", function () {
      // Ladebildschirm wird nach dem Laden der Seite ausgeblendet
      const loadingScreen = document.getElementById('loadingScreen');
      loadingScreen.classList.add('hidden');
    });