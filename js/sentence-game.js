(function () {
    "use strict";

    // Game "Pussla meningar": the words of a sentence are shuffled
    // and the student clicks them in the right order, as fast as
    // possible. Each sentence starts at 100 points and loses one
    // point per second (shown next to the sentence). Maximum time
    // is 60 seconds per sentence; then the correct sentence is
    // shown and the round gives 0 points. The game runs
    // data.rounds rounds (default 10) and then shows a summary.

    var POINTS_START = 100;
    var TIME_MAX_SECONDS = 60;
    var ROUNDS_DEFAULT = 10;
    var PAUSE_AFTER_ROUND_MS = 1800;
    var PAUSE_AFTER_TIMEOUT_MS = 2600;

    function createElement(tag, className, text) {
        var element = document.createElement(tag);
        if (className) {
            element.className = className;
        }
        if (text) {
            element.textContent = text;
        }
        return element;
    }

    function shuffled(list) {
        var copy = list.slice();
        var i = copy.length;
        while (i > 1) {
            i -= 1;
            var j = Math.floor(Math.random() * (i + 1));
            var tmp = copy[i];
            copy[i] = copy[j];
            copy[j] = tmp;
        }
        return copy;
    }

    // The shuffled words must never come out in the correct order
    // already, so the student always has to do something.
    function shuffledWords(words) {
        var result = shuffled(words);
        var guard = 0;
        while (result.join(" ") === words.join(" ") && guard < 20) {
            result = shuffled(words);
            guard += 1;
        }
        return result;
    }

    function mount(container, data) {
        var sentences = Array.isArray(data.sentences)
            ? data.sentences
                .filter(function (sentence) {
                    return Array.isArray(sentence.words) && sentence.words.length > 1;
                })
            : [];
        if (sentences.length === 0) {
            container.appendChild(createElement("p", "", "Spelet har inga meningar än."));
            return function () {};
        }

        var roundsTotal = Math.min(
            Number(data.rounds) > 0 ? Number(data.rounds) : ROUNDS_DEFAULT,
            sentences.length
        );

        var interval = null;
        var timeouts = [];
        var round = 0;
        var totalScore = 0;
        // Shuffle the sentence order so every game feels new.
        sentences = shuffled(sentences);

        function schedule(fn, delay) {
            timeouts.push(setTimeout(fn, delay));
        }

        function stopTimers() {
            if (interval) {
                clearInterval(interval);
                interval = null;
            }
            timeouts.forEach(clearTimeout);
            timeouts = [];
        }

        var root = createElement("section", "sentence-game");
        var heading = createElement("h2", "", data.title || "Pussla meningar");
        heading.tabIndex = -1;
        var intro = createElement(
            "p",
            "",
            data.instructions ||
                "Klicka på orden i rätt ordning så att det blir en korrekt mening."
        );
        var hud = createElement("p", "puzzle-round", "");
        var total = createElement("p", "puzzle-total", "");
        var board = createElement("div");

        function renderHud() {
            hud.textContent = "Omgång " + round + " av " + roundsTotal;
            total.textContent = "Totalt: " + totalScore + " poäng";
        }

        function showSummary() {
            board.replaceChildren();
            var box = createElement("div", "puzzle-summary");
            var headline = createElement("h3", "", "Klar!");
            var score = createElement(
                "p",
                "",
                "Du fick " + totalScore + " poäng av högst " + (roundsTotal * POINTS_START) + " möjliga."
            );
            var again = createElement("button", "", "Börja om");
            again.type = "button";
            again.addEventListener("click", function () {
                totalScore = 0;
                round = 0;
                startRound();
            });
            box.append(headline, score, again);
            board.appendChild(box);
        }

        function finishRound() {
            if (round >= roundsTotal) {
                showSummary();
                heading.focus();
            } else {
                startRound();
            }
        }

        function startRound() {
            stopTimers();
            round += 1;
            renderHud();

            var sentence = sentences[round - 1];
            var words = sentence.words;
            var ticks = 0;
            var done = false;

            var row = createElement("div", "puzzle-row");
            var slots = createElement("div", "puzzle-slots");
            var period = createElement("span", "puzzle-period", ".");
            var points = createElement("span", "puzzle-points", POINTS_START + " poäng");
            row.append(slots, period, points);

            var poolBox = createElement("div", "puzzle-words");

            function currentPoints() {
                return Math.max(POINTS_START - ticks, POINTS_START - TIME_MAX_SECONDS);
            }

            function tick() {
                ticks += 1;
                if (ticks >= TIME_MAX_SECONDS) {
                    timesUp();
                    return;
                }
                points.textContent = currentPoints() + " poäng";
            }

            function markCorrect(buttons, earned, message) {
                buttons.forEach(function (button) {
                    button.classList.add("correct");
                });
                points.textContent = message;
                points.className = "puzzle-points " + (earned > 0 ? "awarded" : "timeout");
                totalScore += earned;
                renderHud();
            }

            function timesUp() {
                if (done) {
                    return;
                }
                done = true;
                stopTimers();
                slots.replaceChildren();
                var buttons = words.map(function (word) {
                    var button = createElement("button", "puzzle-word", word);
                    button.type = "button";
                    button.disabled = true;
                    slots.appendChild(button);
                    return button;
                });
                markCorrect(buttons, 0, "Tiden tog slut! 0 poäng");
                schedule(finishRound, PAUSE_AFTER_TIMEOUT_MS);
            }

            function check() {
                var placed = Array.prototype.slice.call(slots.children)
                    .filter(function (child) {
                        return child.tagName === "BUTTON";
                    })
                    .map(function (button) {
                        return button.textContent;
                    });
                if (placed.length < words.length || done) {
                    return;
                }
                if (placed.join(" ") !== words.join(" ")) {
                    return;
                }
                done = true;
                stopTimers();
                var earned = currentPoints();
                var placedButtons = Array.prototype.slice.call(slots.children)
                    .filter(function (child) {
                        return child.tagName === "BUTTON";
                    });
                placedButtons.forEach(function (button) {
                    button.disabled = true;
                });
                markCorrect(placedButtons, earned, "+" + earned + " poäng");
                schedule(finishRound, PAUSE_AFTER_ROUND_MS);
            }

            // A word button in the pool: clicking moves it into the
            // sentence. A word button in the sentence: clicking moves
            // it back. Both create a fresh button so the click
            // behaviour always matches where the word is shown.
            function poolButton(word) {
                var button = createElement("button", "puzzle-word", word);
                button.type = "button";
                button.addEventListener("click", function () {
                    if (done) {
                        return;
                    }
                    button.remove();
                    slots.appendChild(placeWord(word));
                    check();
                });
                return button;
            }

            function placeWord(word) {
                var button = createElement("button", "puzzle-word", word);
                button.type = "button";
                button.addEventListener("click", function () {
                    if (done) {
                        return;
                    }
                    button.remove();
                    poolBox.appendChild(poolButton(word));
                });
                return button;
            }

            shuffledWords(words).forEach(function (word) {
                poolBox.appendChild(poolButton(word));
            });

            board.replaceChildren(row, poolBox);
            interval = setInterval(tick, 1000);
            heading.focus();
        }

        root.append(heading, intro, hud, total, board);
        container.replaceChildren(root);

        startRound();

        return function stop() {
            stopTimers();
            root.remove();
        };
    }

    window.SentenceGame = { mount: mount };
})();
