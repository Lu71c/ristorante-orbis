/* ==========================================================================
   LUMINA | CUCINA SENSORIALE - MOTORE INTERATTIVO (js/main.js)
   Architettura: Preload RAM, Mobile Drawer, Carta a Tab, Booking Smart & Orbis Telemetry
   ========================================================================== */

document.addEventListener('DOMContentLoaded', () => {

    /* ==========================================================================
       0. ORBIS PRIVACY-FIRST ANALYTICS ENGINE (Zero Cookie • Zero IP • GDPR-Free)
       ========================================================================== */
    const ORBIS_ANALYTICS = (() => {
        const ENDPOINT = 'https://api.siteconsoleorbis.com/api/v1/analytics/hit';
        const SITE_ID = document.body.getAttribute('data-orbis-site') || 'ristorante-orbis';
        const DWELL_MS = 2000; // Soglia minima di permanenza visiva (2 secondi)
        const trackedSessionKeys = new Set();

        function hasSessionFlag(key) {
            if (trackedSessionKeys.has(key)) return true;
            try {
                if (window.sessionStorage && sessionStorage.getItem(key) === '1') {
                    trackedSessionKeys.add(key);
                    return true;
                }
            } catch (_) {}
            return false;
        }

        function setSessionFlag(key) {
            trackedSessionKeys.add(key);
            try {
                if (window.sessionStorage) sessionStorage.setItem(key, '1');
            } catch (_) {}
        }

        function sendPulse(eventType, targetId, label = '') {
            if (!SITE_ID || !targetId) return;
            const params = new URLSearchParams({
                site_id: SITE_ID,
                event_type: eventType,
                target_id: targetId
            });
            if (label) params.set('label', label);

            const url = `${ENDPOINT}?${params.toString()}`;
            const payload = JSON.stringify({
                site_id: SITE_ID,
                event_type: eventType,
                target_id: targetId,
                label: label || ''
            });

            try {
                fetch(url, {
                    method: 'POST',
                    mode: 'cors',
                    keepalive: true,
                    headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
                    body: payload
                }).catch(() => {
                    if (navigator.sendBeacon) {
                        try {
                            navigator.sendBeacon(url, new Blob([payload], { type: 'text/plain;charset=UTF-8' }));
                        } catch (_) {}
                    }
                });
            } catch (_) {
                if (navigator.sendBeacon) {
                    try {
                        navigator.sendBeacon(url, new Blob([payload], { type: 'text/plain;charset=UTF-8' }));
                    } catch (_) {}
                }
            }
        }

        function trackPageView() {
            const lastSeg = (window.location.pathname.split('/').filter(Boolean).pop() || '').trim();
            const cleanPage = /\.html?$/i.test(lastSeg) ? lastSeg : 'index.html';
            const dedupKey = `orbis_pv_${SITE_ID}_${cleanPage}`;
            if (hasSessionFlag(dedupKey)) return;
            setSessionFlag(dedupKey);
            sendPulse('page_view', cleanPage);
        }

        function observeScrollSections() {
            const explicitSections = Array.from(document.querySelectorAll('[data-orbis-section]'));
            const fallbackSections = Array.from(document.querySelectorAll('section[id]')).filter(
                (sec) => !sec.hasAttribute('data-orbis-section') && !sec.querySelector('[data-orbis-section]')
            );
            const sections = [...explicitSections, ...fallbackSections];
            if (!sections.length || !('IntersectionObserver' in window)) return;

            const activeTimers = new Map();
            const observer = new IntersectionObserver((entries) => {
                const viewportH = window.innerHeight || document.documentElement.clientHeight || 800;

                entries.forEach((entry) => {
                    const secId = (entry.target.getAttribute('data-orbis-section') || entry.target.id || '').trim();
                    if (!secId) return;
                    const secKey = `orbis_sec_${SITE_ID}_${secId}`;

                    const isMeaningfullyVisible = entry.isIntersecting && (
                        entry.intersectionRatio >= 0.35 ||
                        (entry.intersectionRect && entry.intersectionRect.height >= viewportH * 0.45)
                    );

                    if (isMeaningfullyVisible) {
                        if (hasSessionFlag(secKey) || activeTimers.has(secId)) return;
                        const timerId = setTimeout(() => {
                            activeTimers.delete(secId);
                            if (hasSessionFlag(secKey)) return;
                            setSessionFlag(secKey);
                            sendPulse('section_view', secId);
                        }, DWELL_MS);
                        activeTimers.set(secId, timerId);
                    } else if (activeTimers.has(secId)) {
                        clearTimeout(activeTimers.get(secId));
                        activeTimers.delete(secId);
                    }
                });
            }, { threshold: [0.15, 0.35] });

            sections.forEach((sec) => observer.observe(sec));
        }

        function bindClickTracking() {
            document.addEventListener('click', (e) => {
                const trackEl = e.target.closest('[data-orbis-track]');
                if (!trackEl) return;
                const trackId = (trackEl.getAttribute('data-orbis-track') || '').trim();
                if (!trackId) return;
                const trackLabel = (trackEl.getAttribute('data-orbis-label') || trackEl.textContent || '').trim().slice(0, 80);
                sendPulse('track_click', trackId, trackLabel);
            });
        }

        return {
            init() {
                trackPageView();
                observeScrollSections();
                bindClickTracking();
            },
            trackCustom(trackId, label) {
                sendPulse('track_click', trackId, label);
            }
        };
    })();

    ORBIS_ANALYTICS.init();

    /* ==========================================================================
       1. PRECARICAMENTO SILENZIOSO IMMAGINI IN RAM
       ========================================================================== */
    const preloadAssetNames = [
        'sfondo-hero',
        'filosofia',
        'piatto1',
        'piatto2',
        'piatto3'
    ];

    preloadAssetNames.forEach((name) => {
        const img = new Image();
        img.src = `img/${name}.webp`;
    });

    /* ==========================================================================
       2. GESTIONE NAVBAR ALLO SCROLL
       ========================================================================== */
    const navbar = document.getElementById('navbar');
    if (navbar) {
        window.addEventListener('scroll', () => {
            navbar.classList.toggle('scrolled', window.scrollY > 40);
        }, { passive: true });
    }

    /* ==========================================================================
       3. HAMBURGER MENU, MOBILE DRAWER & MODALI (Menu & Prenotazione)
       ========================================================================== */
    const hamburgerBtn = document.getElementById('hamburger-btn');
    const mobileDrawer = document.getElementById('mobile-drawer');
    const mobileLinks = document.querySelectorAll('.mobile-link');

    const modalMenu = document.getElementById('modal-menu');
    const modalPrenota = document.getElementById('modal-prenota');
    const menuTriggers = document.querySelectorAll('.open-menu-trigger');
    const bookingTriggers = document.querySelectorAll('.open-booking-trigger');
    const closeButtons = document.querySelectorAll('.modal-close');
    const allModals = [modalMenu, modalPrenota];

    function syncBodyScrollLock() {
        const drawerOpen = Boolean(mobileDrawer && mobileDrawer.classList.contains('open'));
        const modalOpen = allModals.some((m) => m && m.classList.contains('open'));
        document.body.classList.toggle('no-scroll', drawerOpen || modalOpen);
    }

    function toggleMobileMenu() {
        if (!mobileDrawer || !hamburgerBtn) return;
        const isOpen = mobileDrawer.classList.toggle('open');
        hamburgerBtn.classList.toggle('active', isOpen);
        hamburgerBtn.setAttribute('aria-expanded', String(isOpen));
        syncBodyScrollLock();
    }

    function closeMobileMenu() {
        if (!mobileDrawer || !hamburgerBtn) return;
        mobileDrawer.classList.remove('open');
        hamburgerBtn.classList.remove('active');
        hamburgerBtn.setAttribute('aria-expanded', 'false');
        syncBodyScrollLock();
    }

    if (hamburgerBtn && mobileDrawer) {
        hamburgerBtn.addEventListener('click', toggleMobileMenu);
        mobileLinks.forEach((link) => {
            link.addEventListener('click', closeMobileMenu);
        });
    }

    function closeAllModals() {
        allModals.forEach((m) => {
            if (m) {
                m.classList.remove('open');
                m.setAttribute('aria-hidden', 'true');
            }
        });
        syncBodyScrollLock();
    }

    function openModal(modal) {
        closeAllModals();
        closeMobileMenu();
        if (modal) {
            modal.classList.add('open');
            modal.setAttribute('aria-hidden', 'false');
            syncBodyScrollLock();
        }
    }

    menuTriggers.forEach((btn) => {
        btn.addEventListener('click', (e) => {
            e.preventDefault();
            openModal(modalMenu);
        });
    });

    bookingTriggers.forEach((btn) => {
        btn.addEventListener('click', (e) => {
            e.preventDefault();
            openModal(modalPrenota);
        });
    });

    closeButtons.forEach((btn) => {
        btn.addEventListener('click', closeAllModals);
    });

    allModals.forEach((modal) => {
        if (!modal) return;
        modal.addEventListener('click', (e) => {
            if (e.target === modal) closeAllModals();
        });
    });

    window.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            closeAllModals();
            closeMobileMenu();
        }
    });

    window.addEventListener('resize', () => {
        if (window.innerWidth > 768 && mobileDrawer && mobileDrawer.classList.contains('open')) {
            closeMobileMenu();
        }
    });

    /* ==========================================================================
       4. DATABASE E RENDERIZZAZIONE DELLA CARTA (TAB A SCHEDE)
       ========================================================================== */
    const cartaMenuData = {
        degustazione: [
            {
                categoria: "I Percorsi dello Chef",
                voci: [
                    {
                        titolo: "Armonie dei Sensi (5 Portate)",
                        desc: "Un viaggio calibrato tra terra e mare con ingredienti spontanei del litorale e dell'agro romano.",
                        prezzo: "€ 110",
                        nota: "Abbinamento 4 calici selezionati: +€ 55"
                    },
                    {
                        titolo: "Metamorfosi Contemporanea (7 Portate)",
                        desc: "Esperienza gastronomica a mano libera dello Chef: tecniche moderne applicate alle ricette storiche laziali.",
                        prezzo: "€ 145",
                        nota: "Abbinamento 6 grandi riserve: +€ 80"
                    }
                ]
            }
        ],
        antipasti: [
            {
                categoria: "Dall'Orto e dalla Terra",
                voci: [
                    {
                        titolo: "Tartare di Fassona Piemontese",
                        desc: "Battuta al coltello, tuorlo d'uovo marinato alle erbe, tartufo nero estivo e cialda croccante al Parmigiano 36 mesi.",
                        prezzo: "€ 24"
                    },
                    {
                        titolo: "Carciofo alla Giudia Reinterpretato",
                        desc: "Petali dorati ultra-croccanti, cuore morbido cotto a bassa temperatura, emulsione alla mentuccia selvatica e pecorino romano.",
                        prezzo: "€ 20"
                    },
                    {
                        titolo: "Capasanta Scottata & Topinambur",
                        desc: "Capesante dell'Adriatico con vellutata di topinambur alla vaniglia, polvere di caffè arabica e chips di radici.",
                        prezzo: "€ 26"
                    }
                ]
            }
        ],
        primi: [
            {
                categoria: "I Primi della Tradizione e d'Autore",
                voci: [
                    {
                        titolo: "Risotto Zafferano e Oro 24K",
                        desc: "Riso Carnaroli riserva all'onda, pistilli di zafferano puro, riduzione di midollo affumicato e foglia d'oro edibile.",
                        prezzo: "€ 32"
                    },
                    {
                        titolo: "Bottoni di Pasta Ripieni di Coda",
                        desc: "Pasta fresca all'uovo tirata a mano, ripieno di coda alla vaccinara brasata 14 ore e riduzione al cacao amaro e sedano croccante.",
                        prezzo: "€ 26"
                    },
                    {
                        titolo: "Tagliolini al Burro d'Alpeggio e Tartufo Bianco",
                        desc: "Pasta all'uovo 30 tuorli mantecata con burro montato di malga e scaglie fresche di tartufo bianco pregiato.",
                        prezzo: "€ 38"
                    }
                ]
            }
        ],
        secondi: [
            {
                categoria: "Carni Selezionate e Pescato del Giorno",
                voci: [
                    {
                        titolo: "Filetto di Manzo Dry Aged",
                        desc: "Frollatura 45 giorni su brace di quercia, riduzione al cesanese del piglio, purea di sedano rapa e scalogno confit.",
                        prezzo: "€ 36"
                    },
                    {
                        titolo: "Trancio di Ricciola Pescata all'Amo",
                        desc: "Cottura a pelle croccante, brodetto ristretto di scoglio al timo limonato, salicornia e gocce di pomodoro datterino confit.",
                        prezzo: "€ 34"
                    },
                    {
                        titolo: "Piccione Reale in Due Cotture",
                        desc: "Petto rosato al carbone, coscetta laccata al mosto cotto d'uva, terrina di fegato grasso e composta di fichi neri.",
                        prezzo: "€ 40"
                    }
                ]
            }
        ],
        dessert: [
            {
                categoria: "La Pasticceria di Lumina",
                voci: [
                    {
                        titolo: "Sfera di Cioccolato Fondente 72%",
                        desc: "Cuore cremoso di lamponi selvatici, crumble al pistacchio di Bronte DOP e cascata al tavolo di caramello salato caldo.",
                        prezzo: "€ 16"
                    },
                    {
                        titolo: "Tiramisù Sensoriale Scomposto",
                        desc: "Savoiardo soffice imbevuto all'espresso arabica miscela Lumina, spuma calda di mascarpone biologico e caviale al caffè.",
                        prezzo: "€ 14"
                    },
                    {
                        titolo: "Millefoglie Caramellata & Crema Chantilly",
                        desc: "Sfoglia croccante caramellata al burro di Bretagna, crema diplomatica alla vaniglia Bourbon del Madagascar e fragoline di bosco.",
                        prezzo: "€ 15"
                    }
                ]
            }
        ],
        cantina: [
            {
                categoria: "Selezione della Nostra Cantina (450+ Etichette)",
                voci: [
                    {
                        titolo: "Franciacorta Satèn Brut Millesimato DOCG",
                        desc: "Chardonnay in purezza, perlage setoso, sentori di crosta di pane e pesca bianca. Lombardia.",
                        prezzo: "€ 65"
                    },
                    {
                        titolo: "Champagne Grand Cru Blanc de Blancs",
                        desc: "Maison d'élite, freschezza minerale, note di agrumi canditi e gesso. Côte des Blancs, Francia.",
                        prezzo: "€ 125"
                    },
                    {
                        titolo: "Barolo Riserva DOCG 2016",
                        desc: "Nebbiolo 100%, tannini aristocratici, bouquet complesso di viola, goudron e spezie scure. Piemonte.",
                        prezzo: "€ 140"
                    },
                    {
                        titolo: "Brunello di Montalcino DOCG 2017",
                        desc: "Sangiovese grosso, affinamento 36 mesi in botte grande, corpo strutturato ed elegante armonia. Toscana.",
                        prezzo: "€ 110"
                    }
                ]
            }
        ]
    };

    const tabsContainer = document.getElementById('menu-tabs-content');
    const tabButtons = document.querySelectorAll('.tab-btn');

    function renderCategory(catKey) {
        if (!tabsContainer) return;
        const categoryGroups = cartaMenuData[catKey] || [];

        let html = '';
        categoryGroups.forEach((group) => {
            html += `
                <div class="menu-course-category">
                    <h4>${group.categoria}</h4>
                    <div>
            `;
            group.voci.forEach((item) => {
                html += `
                    <div class="menu-item-row">
                        <div style="flex: 1;">
                            <div class="menu-item-title">${item.titolo}</div>
                            <div class="menu-item-desc">${item.desc}</div>
                            ${item.nota ? `<div style="font-size: 0.75rem; color: var(--accent-gold); margin-top: 4px;">${item.nota}</div>` : ''}
                        </div>
                        <div class="menu-item-price">${item.prezzo}</div>
                    </div>
                `;
            });
            html += `
                    </div>
                </div>
            `;
        });

        tabsContainer.innerHTML = html;
    }

    tabButtons.forEach((btn) => {
        btn.addEventListener('click', () => {
            tabButtons.forEach((b) => b.classList.remove('active'));
            btn.classList.add('active');
            const targetCategory = btn.getAttribute('data-tab');
            renderCategory(targetCategory);
        });
    });

    renderCategory('degustazione');

    /* ==========================================================================
       5. SIMULATORE DOWNLOAD CARTA UFFICIALE (PDF)
       ========================================================================== */
    const downloadPdfBtn = document.getElementById('btn-download-pdf');
    if (downloadPdfBtn) {
        downloadPdfBtn.addEventListener('click', () => {
            const originalText = downloadPdfBtn.innerHTML;
            downloadPdfBtn.innerHTML = '<span>⏳</span> Generazione Carta PDF in corso...';
            downloadPdfBtn.style.pointerEvents = 'none';

            setTimeout(() => {
                const pdfContent = `
============================================================
              LUMINA | CUCINA SENSORIALE ROMA              
                 CARTA GASTRONOMICA UFFICIALE              
============================================================

Piazza del Colosseo, 1 - 00184 Roma (RM)
Tel: +39 06 1234 5678 | info@luminacucina.it

I PERCORSI DEGUSTAZIONE:
- Armonie dei Sensi (5 portate): € 110
- Metamorfosi Contemporanea (7 portate): € 145

I NOSTRI CLASSICI:
- Tartare di Fassona Piemontese: € 24
- Risotto Zafferano puro e Foglia d'Oro 24k: € 32
- Sfera di Cioccolato Fondente 72%: € 16

Dalla Cantina: oltre 450 referenze nazionali e internazionali.
Tutti i prezzi sono espressi in Euro, IVA inclusa.
============================================================
                Progettato da The Orbis Project
============================================================
                `;

                const blob = new Blob([pdfContent], { type: 'text/plain;charset=utf-8' });
                const downloadUrl = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = downloadUrl;
                a.download = 'Carta-Ufficiale-Lumina-Roma.txt';
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                setTimeout(() => URL.revokeObjectURL(downloadUrl), 10000);

                downloadPdfBtn.innerHTML = '<span>✅</span> Carta Scaricata!';
                setTimeout(() => {
                    downloadPdfBtn.innerHTML = originalText;
                    downloadPdfBtn.style.pointerEvents = 'auto';
                }, 2500);
            }, 1000);
        });
    }

    /* ==========================================================================
       6. GESTIONE FORM PRENOTAZIONE TAVOLO SMART & WHATSAPP
       ========================================================================== */
    const bookingForm = document.getElementById('booking-form');
    const bookingConfirmation = document.getElementById('booking-confirmation');
    const dateInput = document.getElementById('book-date');

    function getLocalTodayIso() {
        const now = new Date();
        const yyyy = now.getFullYear();
        const mm = String(now.getMonth() + 1).padStart(2, '0');
        const dd = String(now.getDate()).padStart(2, '0');
        return `${yyyy}-${mm}-${dd}`;
    }

    if (dateInput) {
        const today = getLocalTodayIso();
        dateInput.min = today;
        dateInput.value = today;
    }

    if (bookingForm && bookingConfirmation) {
        const voucherEl = document.getElementById('conf-voucher-id');
        const guestNameEl = document.getElementById('conf-guest-name');
        const datetimeEl = document.getElementById('conf-datetime');
        const guestsEl = document.getElementById('conf-guests');
        const occasionEl = document.getElementById('conf-occasion');
        const notesRowEl = document.getElementById('conf-notes-row');
        const notesEl = document.getElementById('conf-notes');
        const whatsappLinkEl = document.getElementById('btn-booking-whatsapp');
        const resetBtn = document.getElementById('btn-reset-booking');

        bookingForm.addEventListener('submit', (e) => {
            e.preventDefault();

            const date = document.getElementById('book-date').value.trim();
            const time = document.getElementById('book-time').value.trim();
            const guests = document.getElementById('book-guests').value.trim();
            const name = document.getElementById('book-name').value.trim();
            const phone = document.getElementById('book-phone').value.trim();
            const occasion = document.getElementById('book-occasion').value.trim();
            const rawNotes = document.getElementById('book-notes').value.trim();
            const notes = rawNotes || 'Nessuna nota specifica';

            const voucherId = 'LUM-' + Math.floor(100000 + Math.random() * 900000);

            ORBIS_ANALYTICS.trackCustom('conversion-prenota-tavolo', 'Conversione: Conferma Tavolo');

            const plainWhatsAppText = [
                'Gentile Lumina, vorrei confermare la prenotazione del tavolo:',
                `• Voucher: ${voucherId}`,
                `• Ospite: ${name}`,
                `• Telefono: ${phone}`,
                `• Data: ${date} alle ore ${time}`,
                `• Persone: ${guests}`,
                `• Occasione: ${occasion}`,
                `• Note / Allergie: ${notes}`
            ].join('\n');

            if (voucherEl) voucherEl.textContent = `Voucher #${voucherId}`;
            if (guestNameEl) guestNameEl.textContent = name;
            if (datetimeEl) datetimeEl.textContent = `${date} • Ore ${time}`;
            if (guestsEl) guestsEl.textContent = guests;
            if (occasionEl) occasionEl.textContent = occasion;

            if (notesRowEl && notesEl) {
                if (rawNotes) {
                    notesEl.textContent = rawNotes;
                    notesRowEl.classList.remove('hidden');
                } else {
                    notesEl.textContent = '';
                    notesRowEl.classList.add('hidden');
                }
            }

            if (whatsappLinkEl) {
                whatsappLinkEl.href = `https://wa.me/390612345678?text=${encodeURIComponent(plainWhatsAppText)}`;
            }

            bookingForm.classList.add('hidden');
            bookingConfirmation.classList.remove('hidden');
        });

        if (resetBtn) {
            resetBtn.addEventListener('click', () => {
                bookingForm.reset();
                if (dateInput) {
                    dateInput.value = getLocalTodayIso();
                }
                bookingConfirmation.classList.add('hidden');
                bookingForm.classList.remove('hidden');
            });
        }
    }

    /* ==========================================================================
       7. ANIMAZIONI DI ENTRATA ALLO SCROLL (REVEAL)
       ========================================================================== */
    const revealElements = document.querySelectorAll('.reveal');
    if ('IntersectionObserver' in window && revealElements.length > 0) {
        const revealObserver = new IntersectionObserver((entries, observer) => {
            entries.forEach((entry) => {
                if (entry.isIntersecting) {
                    entry.target.classList.add('active');
                    observer.unobserve(entry.target);
                }
            });
        }, {
            threshold: 0.15,
            rootMargin: '0px 0px -50px 0px'
        });

        revealElements.forEach((el) => revealObserver.observe(el));
    } else {
        revealElements.forEach((el) => el.classList.add('active'));
    }

});
