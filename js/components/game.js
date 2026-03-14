/**
 * Handles all core logic for the game.
 *
 * @link       https://mickeyuk.github.io
 * @since      1.0.0
 */
function game() { }

/**
 * Game default settings
 */
game.default = {
    lang: "en",                     // Language
    currency: "USD",                // Currency
    currencySymbol: "$",            // Currency symbol
    darkMode: true,                 // Dark mode
    notificationDelay: 2000,        // Money notification delay
    sound: true,                    // Sound effects
    minBet: 0.1,                    // Minimum bet
    maxBet: 50,                     // Maximum bet
    betIncrement: 0.1,              // Bet increment
    canDebt: false,                 // GDK enforces balance server-side
    validate: false,                // Legacy validation disabled; GDK handles it
    validateUrl: 'process.php',     // Process URL (unused with GDK)
    validateOnUpdate: true,         // Validate on personal best?
    token: '',                      // CSRF token
    serverSeed: '',                 // Seed for randomness
    userId: '',                     // User ID for validation
    gdkEnabled: false               // HopperRGS GDK integration flag
}

/**
 * Game settings.
 */
game.config = { ...game.default };

/**
 * Player properties
 */
game.player = {
    id: '',
    balance: 1000,
    wins: 0,
    balance_best: 1000,
}

/**
 * A log of all transactions during play.
 */
game.log = [];

// -----------------------------------------------------------------------------
//#region INITIALIZATION

/**
 * Game localization
 */
game.lang = null;

/**
 * Random seed.
 */
game.seed = null;

/**
 * Get a random sequential number.
 */
game.random = null;

/**
 * For formatting currency.
 */
game.formatter = null;

/**
 * Pause before validating user input.
 */
game.inputDelay = null;

/**
 * The player's bet.
 */
game.bet = game.config.minBet.toFixed(2);

/**
 * The pot total.
 */
game.pot = 0;

/**
 * The game UI canvas.
 */
game.drawFrame = null;

/**
 * Scores
 */
game.scoreSheet = [[],[],[]];

/**
 * Initialize the game.
 *
 * When gdkEnabled is true, skips the login modal and uses the
 * balance/config provided by the GDK bootstrap in index.html.
 *
 * @param {string} container    The game container.
 * @param {object} options      The game options.
 */
game.Init = function (container, options = null) {

    // Set options
    if (options != null) {
        game.config = { ...game.config, ...options };
    }

    // Fetch language file
    fetch(`lang/${game.config.lang}.json`)
        .then((res) => res.json())
        .then((translation) => {

            // Set language
            game.lang = translation;

            // Initialize seed (still useful for non-outcome randomness like visual effects)
            game.SetupSeed();

            // Initialize interface
            game.gameContainer = document.querySelector(container);
            gUI.Init(game.gameContainer);

            // Setup currency
            game.SetupCurrency();

            // Initialize sound effects
            game.InitSounds();

            // Plinko
            game.InitPlinko();

            // GDK mode: skip login modal, balance comes from server
            if (game.config.gdkEnabled) {
                // Update displayed balance with server value
                gUI.balance.innerText = game.config.currencySymbol + game.player.balance.toFixed(2);

                // Set the initial bet
                game.SetBet(game.config.minBet);

                console.log('[GDK] Game UI initialized. Balance:',
                    game.player.balance, game.config.currency);
                return;
            }

            // Legacy login form
            if (game.config.validate) {

                // No user ID set
                if (game.config.userId == '') {

                    var form = document.createElement('form');

                    // User ID
                    game.userEl = gUI.Input('text', game._('form.user_id'), null, '');
                    game.userEl.querySelector('input').setAttribute('required', '');
                    form.appendChild(game.userEl);

                    // Play for a prize?
                    gUI.ShowModal(game._('modal.login.title'), game._('modal.login.content'), [
                        gUI.BtnSecondary('No Thanks', () => {
                            gUI.HideModal();
                        }),
                        gUI.BtnPrimary('Submit', () => {
                            form.reportValidity();
                            if (form.checkValidity()) {
                                game.player.id = game.userEl.querySelector('input').value;
                                gUI.HideModal();
                            }
                        })
                    ])

                    // Form
                    form.setAttribute('method', 'get');
                    form.addEventListener('submit', (e) => {
                        e.preventDefault();
                    });
                    gUI.modalContent.appendChild(form);

                } else {

                    // User ID has been set
                    game.player.id = game.config.userId;

                }

            }

        })
        .catch(() => {
            console.error(`Could not load ${game.config.lang}.json.`);
        });

}

/**
 * Il8n language support.
 * 
 * @param {string} path    The JSON path.
 */
game._ = function(path) {

    var keys = path.split(".");
    var text = keys.reduce((obj, i) => obj[i], game.lang);

    return text;

}

/**
 * Sets up the seed for the random number generator.
 */
game.SetupSeed = function () {

    // Create seed for randomness
    if (game.config.serverSeed == '') {
        var seed = gHelper.xmur3(Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15));
    } else {
        var seed = gHelper.xmur3(game.config.serverSeed);
    }
    game.random = gHelper.sfc32(seed(), seed(), seed(), seed());
    game.random = gHelper.mulberry32(seed());

}

/**
 * Sets up the currency used in the game.
 */
game.SetupCurrency = function () {

    game.formatter = new Intl.NumberFormat(game.config.currency, {
        style: "currency",
        currency: game.config.currency
        //minimumFractionDigits: 0, // (this suffices for whole numbers, but will print 2500.10 as $2,500.1)
        //maximumFractionDigits: 0, // (causes 2500.99 to be printed as $2,501)
    });

}

//#endregion
// -----------------------------------------------------------------------------

// -----------------------------------------------------------------------------
//#region MONEY

/**
 * This validates a player's bet.
 *
 * In GDK mode, the bet is clamped to the player's server-reported balance.
 *
 * @param {mixed} val   The bet amount.
 */
game.SetBet = function (val) {

    // Limit bet to min/max
    val = gHelper.Clamp(val, game.config.minBet, game.config.maxBet);

    // Submitted bet (also clamp to player balance)
    var bet = gHelper.Clamp(parseFloat(val), game.config.minBet, game.player.balance).toFixed(2);

    // Convert to currency format
    gUI.betInput.querySelector('input').value = bet;

    // Allow bet (only if player can afford it)
    game.bet = bet;
    if (parseFloat(bet) <= game.player.balance) {
        gUI.betBottom.classList.remove('disabled');
    }

}

/**
 * Takes bet from player balance and adds to pot,
 * then starts game.
 *
 * In GDK mode, the debit is handled server-side via PlaceBet,
 * so this function only disables controls. The balance update
 * comes from the server response in StartManualGDK.
 */
game.MakeBet = function () {

    if (!game.config.gdkEnabled) {
        // Legacy: subtract bet from player balance locally
        game.Charge(game.bet);

        // Add bet to pot
        game.pot += game.bet;
    }

    // Disable bet form
    gUI.betTop.classList.add('disabled');
    gUI.betCenter.classList.add('disabled');
    gUI.betBottom.classList.add('disabled');

}

/**
 * Pay the player.
 * 
 * @param {number} amount   The amount to pay the player.
 */
game.Pay = function (amount) {

    // Take money from player balance
    game.player.balance += amount;
    game.log.push(game.player.balance);

    // Update Appbar balance
    gUI.balance.innerText = game.config.currencySymbol + game.player.balance.toFixed(2);

    // Create notification
    gUI.CheckoutNotification(amount, 'plus');

}

/**
 * Charge the player.
 * 
 * @param {number} amount   The amount to charge the player.
 */
game.Charge = function (amount) {

    // Take money from player balance
    game.player.balance -= amount;
    game.log.push(game.player.balance);

    // Update Appbar balance
    gUI.balance.innerText = game.config.currencySymbol + game.player.balance.toFixed(2);

    // Create notification
    gUI.CheckoutNotification(amount, 'minus');

}

/**
 * Player takes their winnings.
 *
 * In GDK mode, cashout is handled server-side. This function is only
 * used in legacy mode for leaderboard validation.
 */
game.Cashout = function () {

    // GDK mode: no local cashout needed
    if (game.config.gdkEnabled) {
        game.log = [];
        return;
    }

    // Validation enabled?
    if (game.config.validate) {

        // Player scored a new personal best?
        if (!game.config.validateOnUpdate ||
            (game.player.balance > game.player.balance_best)) {

            // Record new best
            game.player.balance_best = game.player.balance;

            // Name and wallet set?
            if (game.player.playerName != '' && game.player.wallet != '') {
                var xhr = new XMLHttpRequest();
                xhr.open("POST", game.config.validateUrl, true);
                xhr.setRequestHeader('Content-Type', 'application/json');
                xhr.send(JSON.stringify({
                    id: game.player.id,
                    balance: game.player.balance,
                    transactions: game.log,
                    token: game.config.token
                }));
                xhr.onload = function () {
                    console.log("Leaderboard updated!");
                    console.log(xhr.responseText);
                }
            }

        }

    }

    // Clear log
    game.log = [];

}

//#endregion
// -----------------------------------------------------------------------------

// -----------------------------------------------------------------------------
//#region AUDIO

/**
 * Stores all the loaded audio files.
 */
game.sounds = {};
 
/**
 * Adds all the game sounds.
 */
game.InitSounds = function () {
    
    game.sounds.select = 'audio/select.mp3';
    game.sounds.win = 'audio/win.wav';
    game.sounds.whoosh = 'audio/whoosh.mp3';
    game.sounds.popup = 'audio/popup.mp3';
    game.sounds.money = 'audio/money.mp3';

}

/**
 * Plays a sound.
 * 
 * @param {Audio} sound    The audio to play.
 */
game.PlaySound = function (sound) {

    // Play sound
    if (game.config.sound) {
        var audio = new Audio(sound);
        audio.play();
        audio.remove();
    }

}
 
 //#endregion
// -----------------------------------------------------------------------------

// -----------------------------------------------------------------------------
//#region PLINKO

/**
 * Number of pin rows.
 */
game.pinCount = 16;

/**
 * Array of all the board pins.
 */
game.pins = [];

/**
 * Array of all the balls.
 */
game.balls = [];

/**
 * Array of all the win zones.
 */
game.winZones = [];

/**
 * All the UI win zone elements for drawing to canvas.
 */
game.uiZones = [[], [], []];

/**
 * Is player currently autobetting?
 */
game.autoBetting = false;

/**
 * For autobetting
 */
game.interval = null;

/**
 * The value of the colour types
 */
game.typeValues = [0.5, 0.28, 0.12];

/**
 * Initializes everything for the Plinko game.
 */
game.InitPlinko = function () {

    // Initialize Matter.JS
    game.InitMatter();

    // Move balls where they need to be
    game.MoveBalls();

    // Setup Plinko board
    game.SetupBoard(game.pinCount);

    // Initialize collisions
    game.InitCollisions();

};

/**
 * Initializes Matter.JS.
 */
game.InitMatter = function () {

    // module aliases
    var Engine = Matter.Engine,
        Render = Matter.Render,
        Runner = Matter.Runner,
        Bodies = Matter.Bodies,
        Composite = Matter.Composite;
    
    // Plugins
    Matter.use('matter-attractors');

    // Dimensions
    game.width = gUI.gameFrame.clientHeight;
    game.height = gUI.gameFrame.clientHeight;
    game.cx = game.width / 2;
    game.cy = game.height / 2;

    // Create an engine
    game.engine = Matter.Engine.create({
        enableSleeping: false,
        positionIterations: 12,
    });
    //game.engine.gravity.y = 0.35;
    game.engine.gravity.y = game.height / 1500;
    console.log(game.engine.gravity.y);

    // Create a renderer
    game.render = Render.create({
        element: gUI.gameFrame,
        engine: game.engine,
        options: {
            width: game.width,
            height: game.height,
            wireframes: false
        }
    });

    /*
    window.addEventListener('resize', () => { 
        game.render.bounds.max.x = gUI.gameFrame.clientWidth;
        game.render.bounds.max.y = gUI.gameFrame.clientHeight;
        game.render.options.width = gUI.gameFrame.clientWidth;
        game.render.options.height = gUI.gameFrame.clientHeight;
        game.render.canvas.width = gUI.gameFrame.clientWidth;
        game.render.canvas.height = gUI.gameFrame.clientHeight;
    });
    */

    // Run the renderer
    Render.run(game.render);

    // Create runner
    game.runner = Runner.create();

    // Run the engine
    Runner.run(game.runner, game.engine);

    // Create canvas for UI
    game.uiCanvas = document.createElement('canvas');
    game.uiCanvas.id = "g-ui-canvas";
    game.uiCanvas.width = game.width;
    game.uiCanvas.height = game.height;
    
    gUI.gameFrame.appendChild(game.uiCanvas);

}

/**
 * Handles all the collision events.
 */
game.InitCollisions = function() {

    // Matter.js collision event
    Matter.Events.on(game.engine, "collisionStart", function(event) {

        // Get all pairs
        var pairs = event.pairs;

        // If ball enters the win zone
        if (pairs[0].bodyA.label == 'zone' && pairs[0].bodyB.label == 'ball') {
            game.BallWin(pairs[0].bodyA, pairs[0].bodyB);
        } else
        if (pairs[0].bodyA.label == 'ball' && pairs[0].bodyB.label == 'zone') {
            game.BallWin(pairs[0].bodyB, pairs[0].bodyA);
        }

    });

}

/**
 * Sets up the Plinko board.
 */
game.SetupBoard = function (n) {

    // Clear existing pins
    game.pins.forEach(function (pin) {

        // Remove pin from world
        Matter.World.remove(game.engine.world, pin);

    });

    // Clear existing zones
    game.winZones.forEach(function (zone) {

        // Remove zone from world
        Matter.World.remove(game.engine.world, zone);

    });
    
    // Reset
    game.pins = [];
    game.winZones = [];
    game.uiZones = [[], [], []];
    game.pinCount = n;
    game.odds = [];
    if (game.drawFrame) window.cancelAnimationFrame(game.drawFrame);

    // Set odds
    game.odds = game.CalculateOdds(n);

    // Toggle buttons
    switch (n) {

        case 14:
            gUI.btn12.classList = 'g-btn-default g-btn-primary';
            gUI.btn14.classList = 'g-btn-default g-btn-secondary';
            gUI.btn16.classList = 'g-btn-default g-btn-secondary';
            break;
     
        case 16:
            gUI.btn12.classList = 'g-btn-default g-btn-secondary';
            gUI.btn14.classList = 'g-btn-default g-btn-primary';
            gUI.btn16.classList = 'g-btn-default g-btn-secondary';
            break;
        
        case 18:
            gUI.btn12.classList = 'g-btn-default g-btn-secondary';
            gUI.btn14.classList = 'g-btn-default g-btn-secondary';
            gUI.btn16.classList = 'g-btn-default g-btn-primary';
        break;

    }

    var xspace = (game.width / n) / 1.1;
    var yspace = (game.height / n) / 1.1;
    var x = game.cx - xspace;
    var y = game.height / 12;

    // Pin loop
    var i, j;
    for (i = 3; i <= n; i++) {
        for (j = 0; j < i; j++) {
            game.CreatePin(x, y, (game.width / n) / 8);
            x += xspace;
        }
        x = x - (i * xspace) - (xspace / 2);
        y += yspace;
    }

    // Walls
    var wall = Matter.Bodies.rectangle(xspace/1.5, game.cy, xspace, game.height,
        { isStatic: true, render: { fillStyle: "transparent" }
    });
    Matter.Composite.add(game.engine.world, wall);

    var wall = Matter.Bodies.rectangle(game.width - (xspace / 1.5), game.cy, xspace, game.height,
        { isStatic: true, render: { fillStyle: "transparent" }
    });
    Matter.Composite.add(game.engine.world, wall);

    // Set colours
    game.ToggleDarkMode();

    // Win zones
    game.SetupWinZones(n, x, y, xspace, yspace);

}

/**
 * Sets up the win zones.
 * 
 * @param {number} n        Number of pins. 
 * @param {number} x        X position. 
 * @param {number} y        Y position. 
 * @param {number} xspace   X spacing. 
 * @param {number} yspace   Y spacing. 
 */
game.SetupWinZones = function (n, x, y, xspace, yspace) {

    var width = (game.width / n) / 1.2;

    var ctx = game.uiCanvas.getContext('2d');
    ctx.font = width / 2 + "px Arial";
    ctx.textAlign = "center";
    ctx.textBaseline = 'middle';

    // Starting position
    x += xspace;
    y -= 4;
    var xx = x;
    for (var i = 0; i < 3; i++) {

        for (var j = 0; j < game.pinCount-1; j++) {

            var options = {
                isStatic: true,
                isSensor: true,
                render: {
                    fillStyle: "transparent",
                }
            };

            // Create a new body 
            var zone = Matter.Bodies.rectangle(x, y, width, width, options);
            zone.label = 'zone';
            zone.index = j;
            game.winZones.push(zone);

            // Add to scene
            Matter.Composite.add(game.engine.world, zone);
            game.odds[i][j].x = x;
            game.odds[i][j].y = y;

            // Draw win zone on UI
            game.uiZones[i].push({
                x: x,
                y: y,
                width: width,
                height: width,
                start_x: x,
                start_y: y,
                min_size: width,
                max_size: width + (width / 10),
                valueType: i,
                index: j,
                bg: game.TypeColor(i),
                color1: '#000',
                color2: '#FFF',
                opacity: 0,
                steps: 120,
                step: 0,
                hit: false,
            });

            x += xspace;

        }

        x = xx;
        y += yspace;

    }

    // Draw UI
    game.drawFrame = window.requestAnimationFrame(game.DrawUI);

}

/**
 * Draws all the UI win zones.
 */
game.DrawUI = function () {

    var ctx = game.uiCanvas.getContext('2d');
    ctx.font = ((game.width / game.pinCount) / 1.2) / 2 + "px Arial";
    ctx.textAlign = "center";
    ctx.textBaseline = 'middle';
    ctx.clearRect(0, 0, game.width, game.height);

    // Draw win zones
    var multi = 0;
    for (var i = 0; i < 1; i++) {
        for (var j = 0; j < game.pinCount-1; j++) {

            // Zone object
            var zone = game.uiZones[i][j];

            // Grow on zone hit
            if (zone.hit) {
                if (zone.width < zone.max_size) {
                    zone.width += (zone.max_size - zone.min_size) / 30;
                    zone.height += (zone.max_size - zone.min_size) / 30;
                } else {
                    zone.hit = false;
                }
            } else {
                if (zone.width > zone.min_size) {
                    zone.width -= (zone.max_size - zone.min_size) / 30;
                    zone.height -= (zone.max_size - zone.min_size) / 30;
                }
            }

            ctx.globalAlpha = 1;
            ctx.fillStyle = zone.bg;
            ctx.roundRect(zone.x - (zone.width / 2), zone.y - (zone.width / 2), zone.width, zone.width, { upperLeft: 4, upperRight: 4, lowerLeft: 4, lowerRight: 4 }, true, false);

            ctx.fillStyle = "black";

            ctx.fillText(game.odds[i][j].value, zone.x, zone.y + 1);

        }

        // multi += 2;

    }

    // Update
    game.drawFrame = window.requestAnimationFrame(game.DrawUI);

}

/**
 * Handles all the collision events.
 */
game.MoveBalls = function () {
}

/**
 * Ball entered win zone.
 *
 * When GDK is enabled, the win amount comes from the server response
 * rather than being calculated locally from the odds table.
 *
 * @param {*} zone
 * @param {*} ball
 */
game.BallWin = function(zone, ball) {

    // Activate win zone
    game.uiZones[ball.valueType][zone.index].hit = true;

    // Sound effect
    game.PlaySound(game.sounds.win);

    // Calculate winnings
    var winnings;
    if (game.config.gdkEnabled && game.gdkPlayResult) {
        // Use server-determined win amount
        winnings = game.gdkPlayResult.winAmount || 0;

        // Update balance from server (already includes the win)
        game.player.balance = game.gdkPlayResult.balance;
        gUI.balance.innerText = game.config.currencySymbol + game.player.balance.toFixed(2);

        // Show win notification if there are winnings
        if (winnings > 0) {
            gUI.CheckoutNotification(winnings, 'plus');
        }
    } else {
        // Legacy: calculate locally
        winnings = game.odds[ball.valueType][zone.index].value * game.bet;
        game.Pay(winnings);
    }

    // Remove anchor
    Matter.World.remove(game.engine.world, ball.anchor);

    // Remove ball
    Matter.World.remove(game.engine.world, ball);
    game.balls.splice(game.balls.indexOf(ball), 1);

    // Clear server outcome
    gHelper.ClearServerOutcome();

    // Check if all balls are gone
    if (game.balls.length == 0) {

        // Enable board type setting
        gUI.betPins.classList.remove('disabled');

        if (game.config.gdkEnabled && window.gdkClient) {
            // GDK: End round, then start new round for next drop
            game.EndGDKRound();
        } else {
            // Legacy: Update leaderboard
            game.Cashout();
        }

    }

}

/**
 * Ends the current GDK round and prepares for the next drop.
 * Called after ball animation completes (all balls settled).
 */
game.EndGDKRound = async function() {
    try {
        // End the current round
        var endResult = await window.gdkClient.end();
        console.log('[GDK] EndGame result:', endResult);

        // Update balance from end result
        game.player.balance = endResult.balance;
        gUI.balance.innerText = game.config.currencySymbol + game.player.balance.toFixed(2);

        // Start a new round for the next drop
        var newRoundResult = await window.gdkClient.newRound();
        console.log('[GDK] NewRound result:', newRoundResult);

        // Update balance from new round
        game.player.balance = newRoundResult.balance;
        gUI.balance.innerText = game.config.currencySymbol + game.player.balance.toFixed(2);

    } catch (err) {
        console.error('[GDK] EndGame/NewRound failed:', err);

        // If session expired, show error
        if (err.isSessionError) {
            gUI.ShowModal('Session Expired',
                '<p>Your session has expired. Please reload the game.</p>',
                [gUI.BtnPrimary('Reload', function() { location.reload(); })]);
            return;
        }
    } finally {
        // Reset GDK round state
        game.gdkRoundInFlight = false;
        game.gdkPlayResult = null;

        // Re-enable controls if player has enough balance
        if (game.player.balance >= game.config.minBet) {
            game.SetBet(parseFloat(gUI.betInput.querySelector('input').value).toFixed(2));
            gUI.betTop.classList.remove('disabled');
            gUI.betCenter.classList.remove('disabled');
            gUI.betBottom.classList.remove('disabled');
        } else {
            // Not enough balance -- show message
            gUI.ShowModal('Insufficient Balance',
                '<p>Your balance is too low to continue playing.</p>',
                [gUI.BtnPrimary('OK', gUI.HideModal)]);
        }
    }
}

/**
 * Calculate the odds of winning.
 * 
 * @param {number} n - Number of pins.
 */
game.CalculateOdds = function (n) {

    var pascals = gHelper.Pascals(n - 1);
    var pascalOdds = pascals[pascals.length - 1];

    var odds = [[], [], []];
    var multiplier = Math.round(pascalOdds.length / 2) - 1;
    
    for (var i = 0; i < 3; i++) {
        for (var j = 0; j < pascalOdds.length; j++) {

            var value;
            switch (i) {
                case 1:
                    value = (Math.abs(multiplier) > 3 ? 0.3 * (Math.abs(multiplier) * (i+1)) : 0.2 * Math.abs(multiplier));
                    break;
                case 2:
                    value = (Math.abs(multiplier) > 4 ? 0.2 * (Math.abs(multiplier) * (i+2)) : 0.2 * Math.abs(multiplier));
                    break;
                default:
                    value = 0.5 * Math.abs(multiplier);
                    break;
            }

            odds[i].push({
                rating: pascalOdds[j],
                x: 0,
                y: 0,
                multiplier: Math.abs(multiplier),
                value: value.toFixed(1).replace(/[.,]0$/, "")
            });
            multiplier--;
        }
        multiplier = Math.round(pascalOdds.length / 2) - 1;
    }

    return odds;

}

/**
 * Creates a pin on the board.
 * 
 * @param {number} x    The x position.
 * @param {number} y    The y position.
 * @param {number} r    The radius.
 */
game.CreatePin = function(x, y, r) {

    // Create a new body
    var pin = Matter.Bodies.circle(x, y, r, {
        isStatic: true,
        density: 1,
        restitution: 1,
        friction: 0,
        render: {
            fillStyle: (game.config.darkMode) ? '#fff' : '#000',
        }
    });
    game.pins.push(pin);

    // Add to scene
    Matter.Composite.add(game.engine.world, pin);

}

/**
 * Creates a plinko ball.
 *
 * When GDK is enabled and a server outcome is set, the ball is guided
 * to the server-specified target slot using an attractor that follows
 * the predetermined path through the pegs.
 *
 * @param {number} type     Type/value of ball.
 */
game.CreateBall = function (type = 0) {

    var target;
    var space = (game.width / game.pinCount) / 1.1;

    // Determine target based on server outcome or local PRNG
    if (gHelper.HasServerOutcome() && gHelper.serverTargetSlot !== null) {
        // GDK mode: target the server-specified slot
        var slotIndex = gHelper.serverTargetSlot;

        // Clamp to valid range
        if (slotIndex < 0) { slotIndex = 0; }
        if (slotIndex >= game.odds[type].length) { slotIndex = game.odds[type].length - 1; }

        target = game.odds[type][slotIndex];
    } else {
        // Legacy PRNG mode: pick a random target
        var half = Math.ceil(game.odds[type].length / 2);
        var oddsList = [
            game.odds[type].slice(0, half),
            game.odds[type].slice(-half)
        ];

        // Left or right
        var n = Math.round(game.random());

        // Select random odds from array
        var randomMax = Math.max.apply(Math, oddsList[n].map(function (o) { return o.rating; }));
        randomVal = Math.round(game.random() * randomMax);

        target = oddsList[n].reduce((acc, obj) =>
           Math.abs(randomVal - obj.rating) < Math.abs(randomVal - acc.rating) ? obj : acc
        );
    }

    // Position
    var x = (target.x < game.cx ? game.cx - (space / 2) : game.cx + (space / 2));
    var y = 0;

    // Radius
    var radius = (game.width / game.pinCount) / 5;

    // Create a new body
    var ball = Matter.Bodies.circle(x, y, radius, {
        isStatic: false,
        restitution: .5,
        friction: .1,
        frictionAir: .03,
        render: {
            fillStyle: game.TypeColor(type),
        }
    });
    ball.label = 'ball';
    game.balls.push(ball);
    ball.index = game.balls.length - 1;
    ball.valueType = type;

    // Track peg row for server-path guidance
    ball._lastPegRow = -1;
    ball._serverGuided = gHelper.HasServerOutcome();

    // Build a row-by-row target X position array if server path is available.
    // This lets the attractor smoothly guide the ball through each row
    // following the predetermined left/right path.
    var targetXPositions = null;
    if (ball._serverGuided && gHelper.serverPath) {
        targetXPositions = game.BuildTargetXPositions(gHelper.serverPath);
    }

    // Create anchor that guides the ball toward the target
    var anchor = Matter.Bodies.circle(target.x, ball.position.y, 3, {
        isStatic: true,
        isSensor: true,
        render: {
            fillStyle: "transparent",
        },
        plugin: {
            attractors: [
                function () {
                    anchor.position.y = ball.position.y + space;

                    // If server-guided with row-by-row targets, update anchor X
                    // based on which peg row the ball is currently passing through
                    if (ball._serverGuided && targetXPositions) {
                        var rowIndex = game.GetBallPegRow(ball);
                        if (rowIndex >= 0 && rowIndex < targetXPositions.length) {
                            anchor.position.x = targetXPositions[rowIndex];
                        }
                    }

                    // Apply attractive force toward anchor
                    var forceMult = ball._serverGuided ? 0.0000002 : 0.0000001;
                    var force = {
                        x: (anchor.position.x - ball.position.x) * forceMult,
                        y: (anchor.position.y - ball.position.y) * 0.0000001,
                    };

                    // Apply force to both bodies
                    Matter.Body.applyForce(anchor, anchor.position, Matter.Vector.neg(force));
                    Matter.Body.applyForce(ball, ball.position, force);
                }
            ]
        }
    });
    ball.anchor = anchor;

    // Add to scene
    Matter.Composite.add(game.engine.world, [anchor, ball]);

    return ball;

}

/**
 * Determines which peg row a ball is currently at, based on its Y position.
 *
 * @param {Matter.Body} ball  The ball body.
 * @returns {number}          Row index (0-based from first deflection row), or -1.
 */
game.GetBallPegRow = function(ball) {
    var yStart = game.height / 12;  // first row Y (from SetupBoard)
    var ySpace = (game.height / game.pinCount) / 1.1;
    var row = Math.floor((ball.position.y - yStart + ySpace / 2) / ySpace);
    return row;
}

/**
 * Builds an array of X positions for the attractor anchor at each peg row,
 * based on the server-provided path of left/right deflections.
 *
 * The ball starts at center. At each row, it deflects left or right.
 * We compute the cumulative position through the peg grid.
 *
 * @param {Array<number>} path  Array of 0 (left) / 1 (right) per row.
 * @returns {Array<number>}     X position for attractor at each row.
 */
game.BuildTargetXPositions = function(path) {
    var xSpace = (game.width / game.pinCount) / 1.1;
    var startX = game.cx;
    var positions = [];

    // The pegs start at row 3 in the board. The first row has 3 pegs centered.
    // Each subsequent row has one more peg, offset by half xSpace.
    // The ball enters from the top at center and deflects at each row.

    // Track cumulative offset from center
    var currentX = startX;

    for (var i = 0; i < path.length; i++) {
        if (path[i] === 1) {
            // Right deflection
            currentX += xSpace / 2;
        } else {
            // Left deflection
            currentX -= xSpace / 2;
        }
        positions.push(currentX);
    }

    // Fill remaining rows with the final position (coast to target)
    var totalRows = game.pinCount;
    while (positions.length < totalRows) {
        positions.push(currentX);
    }

    return positions;
}

/**
 * Set the color based on ball/bet type.
 * 
 * @param {number} type 
 * 
 * @returns {string}
 */
game.TypeColor = function(type) {

    switch (type) {
        case 0:
            return '#03A007';
        case 1:
            return '#FF9502';
        case 2:
            return '#D33B3B';
    }

}

/**
 * Whether a GDK round is currently in flight (waiting for server response
 * or ball is still animating).
 */
game.gdkRoundInFlight = false;

/**
 * The GDK play result for the current drop, stored so BallWin can use
 * the server-determined win amount.
 */
game.gdkPlayResult = null;

/**
 * Starts a manual game.
 *
 * When GDK is enabled, this function:
 * 1. Calls GDKClient.play() to get the server-determined outcome
 * 2. Sets the server outcome on gHelper so the ball path is predetermined
 * 3. Creates the ball with server-guided physics
 * 4. On ball landing (BallWin), uses server win amount and calls end()/newRound()
 *
 * @param {number} type     The bet type (0=green, 1=yellow, 2=red).
 */
game.StartManual = function (type) {

    // If GDK is enabled, delegate to async GDK flow
    if (game.config.gdkEnabled && window.gdkClient) {
        game.StartManualGDK(type);
        return;
    }

    // --- Legacy (non-GDK) flow ---

    // Disable board type options
    gUI.betPins.classList.add('disabled');

    // Sound effect
    game.PlaySound(game.sounds.money);

    // Set bet
    game.MakeBet();

    // Create ball
    game.CreateBall(type);

    // Short delay before can bet again
    setTimeout(function () {
        if (game.config.canDebt || game.player.balance >= game.config.minBet) {
            game.SetBet(parseFloat(gUI.betInput.querySelector('input').value).toFixed(2));
            gUI.betTop.classList.remove('disabled');
            gUI.betCenter.classList.remove('disabled');
            gUI.betBottom.classList.remove('disabled');
        }
    }, 2000);

}

/**
 * GDK-integrated manual game start.
 * Calls the server for the outcome, then animates the ball to match.
 *
 * @param {number} type  The bet type (0=green/low, 1=yellow/medium, 2=red/high).
 */
game.StartManualGDK = async function (type) {

    // Prevent double-clicks while round is in flight
    if (game.gdkRoundInFlight) {
        return;
    }
    game.gdkRoundInFlight = true;

    // Disable all controls
    gUI.betPins.classList.add('disabled');
    gUI.betTop.classList.add('disabled');
    gUI.betCenter.classList.add('disabled');
    gUI.betBottom.classList.add('disabled');

    // Sound effect
    game.PlaySound(game.sounds.money);

    // Map type to risk level name
    var riskMap = ['low', 'medium', 'high'];
    var risk = riskMap[type] || 'low';

    // Map pinCount to row value (pinCount includes border rows)
    var rows = game.pinCount;

    var betAmount = parseFloat(game.bet);

    try {
        // Call server: PlaceBet
        var result = await window.gdkClient.play(betAmount, {
            action: 'drop',
            parameters: {
                risk: risk,
                rows: rows
            }
        });

        console.log('[GDK] PlaceBet result:', result);

        // Store the play result for BallWin to reference
        game.gdkPlayResult = result;

        // Update balance from server (debit already happened server-side)
        game.player.balance = result.balance;
        gUI.balance.innerText = game.config.currencySymbol + game.player.balance.toFixed(2);

        // Show charge notification
        gUI.CheckoutNotification(betAmount, 'minus');

        // Extract server outcome
        var outcome = result.outcome || {};
        var serverOutcome = {
            targetSlot: (outcome.targetSlot !== undefined) ? outcome.targetSlot : outcome.landingSlot,
            multiplier: outcome.multiplier || result.winMultiplier || null,
            winAmount: result.winAmount || null,
            path: outcome.path || null
        };

        // If server didn't provide a target slot, compute from multiplier
        // by finding the matching slot in the odds table
        if (serverOutcome.targetSlot === undefined || serverOutcome.targetSlot === null) {
            if (serverOutcome.multiplier !== null) {
                serverOutcome.targetSlot = game.FindSlotByMultiplier(
                    serverOutcome.multiplier, type
                );
            }
        }

        // Set the server outcome so the ball path is predetermined
        gHelper.SetServerOutcome(serverOutcome);

        // Create ball (will be guided by server path)
        game.CreateBall(type);

    } catch (err) {
        console.error('[GDK] PlaceBet failed:', err);
        game.gdkRoundInFlight = false;
        game.gdkPlayResult = null;
        gHelper.ClearServerOutcome();

        // Re-enable controls
        gUI.betTop.classList.remove('disabled');
        gUI.betCenter.classList.remove('disabled');
        gUI.betBottom.classList.remove('disabled');
        gUI.betPins.classList.remove('disabled');

        // Show error to player
        if (err.isInsufficientFunds) {
            gUI.ShowModal('Insufficient Funds',
                '<p>You do not have enough balance to place this bet.</p>',
                [gUI.BtnPrimary('OK', gUI.HideModal)]);
        } else if (err.isSessionError) {
            gUI.ShowModal('Session Expired',
                '<p>Your session has expired. Please reload the game.</p>',
                [gUI.BtnPrimary('Reload', function() { location.reload(); })]);
        } else {
            gUI.ShowModal('Error',
                '<p>' + (err.message || 'An error occurred.') + '</p>',
                [gUI.BtnPrimary('OK', gUI.HideModal)]);
        }
    }

}

/**
 * Find the slot index whose multiplier best matches the server-provided multiplier.
 *
 * @param {number} multiplier   The server-provided multiplier value.
 * @param {number} type         The bet type (0=green, 1=yellow, 2=red).
 * @returns {number}            The slot index (0-based).
 */
game.FindSlotByMultiplier = function(multiplier, type) {
    var odds = game.odds[type];
    if (!odds || odds.length === 0) {
        return Math.floor(odds ? odds.length / 2 : 0);
    }

    var bestIndex = 0;
    var bestDiff = Infinity;
    for (var i = 0; i < odds.length; i++) {
        var diff = Math.abs(parseFloat(odds[i].value) - multiplier);
        if (diff < bestDiff) {
            bestDiff = diff;
            bestIndex = i;
        }
    }
    return bestIndex;
}

/**
 * Starts an auto betting game.
 *
 * When GDK is enabled, auto-betting is disabled because each drop
 * requires a server round-trip (PlaceBet -> EndGame -> NewRound).
 * The sequential nature makes rapid auto-betting impractical.
 */
game.StartAuto = function () {

    // GDK mode: auto-betting not supported (each round needs server calls)
    if (game.config.gdkEnabled) {
        gUI.ShowModal('Auto-Bet Unavailable',
            '<p>Auto-betting is not available in this mode. Please use manual betting.</p>',
            [gUI.BtnPrimary('OK', function() {
                gUI.HideModal();
                gUI.ManualButtons();
            })]);
        return;
    }

    // --- Legacy (non-GDK) auto-bet flow ---

    // Disable board type options
    gUI.betPins.classList.add('disabled');

    // Sound effect
    game.PlaySound(game.sounds.money);

    // Autobetting
    game.autoBetting = true;

    // Show stop button
    gUI.autobetButton.innerHTML = 'Stop';
    gUI.betBottom.classList.remove('disabled');
    gUI.autobetButton.onclick = {};
    gUI.autobetButton.addEventListener('click', function () {
        game.autobetting = false;
        gUI.betBottom.classList.add('disabled');
        if (game.config.canDebt || game.player.balance >= game.config.minBet) {
            if (game.interval) clearInterval(game.interval);
            game.SetBet(parseFloat(gUI.betInput.querySelector('input').value).toFixed(2));
            gUI.betTop.classList.remove('disabled');
            gUI.betCenter.classList.remove('disabled');
            gUI.betBottom.classList.remove('disabled');
            gUI.AutoButtons();
        }
    });

    game.interval = setInterval(function () {

        if (document.hasFocus()) {
            game.MakeBet();
            gUI.betBottom.classList.remove('disabled');
            game.CreateBall(0);
        }

    }, 2000);

}

/**
 * Modify game mode based on colour scheme.
 */
game.ToggleDarkMode = function() {

    // Update pins
    for (let i = 0; i < game.pins.length; i++) {
        game.pins[i].render.fillStyle = (game.config.darkMode) ? '#fff' : '#757575';
    }

}

//#endregion
// -----------------------------------------------------------------------------
