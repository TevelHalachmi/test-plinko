/**
 * Helper functions.
 *
 * @link       https://mickeyuk.github.io
 * @since      1.0.0
 */
function gHelper() { }

/** 
 * Draws a rounded rectangle using the current state of the canvas.  
 * If you omit the last three params, it will draw a rectangle  
 * outline with a 5 pixel border radius  
 * @param {Number} x The top left x coordinate 
 * @param {Number} y The top left y coordinate  
 * @param {Number} width The width of the rectangle  
 * @param {Number} height The height of the rectangle 
 * @param {Object} radius All corner radii. Defaults to 0,0,0,0; 
 * @param {Boolean} fill Whether to fill the rectangle. Defaults to false. 
 * @param {Boolean} stroke Whether to stroke the rectangle. Defaults to true. 
 */
CanvasRenderingContext2D.prototype.roundRect = function (x, y, width, height, radius, fill, stroke) {
    var cornerRadius = { upperLeft: 0, upperRight: 0, lowerLeft: 0, lowerRight: 0 };
    if (typeof stroke == "undefined") {
        stroke = true;
    }
    if (typeof radius === "object") {
        for (var side in radius) {
            cornerRadius[side] = radius[side];
        }
    }

    this.beginPath();
    this.moveTo(x + cornerRadius.upperLeft, y);
    this.lineTo(x + width - cornerRadius.upperRight, y);
    this.quadraticCurveTo(x + width, y, x + width, y + cornerRadius.upperRight);
    this.lineTo(x + width, y + height - cornerRadius.lowerRight);
    this.quadraticCurveTo(x + width, y + height, x + width - cornerRadius.lowerRight, y + height);
    this.lineTo(x + cornerRadius.lowerLeft, y + height);
    this.quadraticCurveTo(x, y + height, x, y + height - cornerRadius.lowerLeft);
    this.lineTo(x, y + cornerRadius.upperLeft);
    this.quadraticCurveTo(x, y, x + cornerRadius.upperLeft, y);
    this.closePath();
    if (stroke) {
        this.stroke();
    }
    if (fill) {
        this.fill();
    }
}

/**
 * Random Range
 * 
 * @param {*} min 
 * @param {*} max 
 * @returns 
 */
gHelper.RandomRange = function(min, max) {
    return game.random() * (max - min) + min;
}

/**
 * MurmurHash3's mixing function
 * 
 * @param {*} str 
 * @returns 
 */
 gHelper.xmur3 = function(str) {
    for(var i = 0, h = 1779033703 ^ str.length; i < str.length; i++)
        h = Math.imul(h ^ str.charCodeAt(i), 3432918353),
        h = h << 13 | h >>> 19;
    return function() {
        h = Math.imul(h ^ h >>> 16, 2246822507);
        h = Math.imul(h ^ h >>> 13, 3266489909);
        return (h ^= h >>> 16) >>> 0;
    }
}

/**
 * sfc32 is part of the PractRand random number testing suite.
 * 
 * @param {*} a 
 * @param {*} b 
 * @param {*} c 
 * @param {*} d 
 * @returns 
 */
gHelper.sfc32 = function(a, b, c, d) {
    return function() {
      a >>>= 0; b >>>= 0; c >>>= 0; d >>>= 0; 
      var t = (a + b) | 0;
      a = b ^ b >>> 9;
      b = c + (c << 3) | 0;
      c = (c << 21 | c >>> 11);
      d = d + 1 | 0;
      t = t + d | 0;
      c = c + t | 0;
      return (t >>> 0) / 4294967296;
    }
}

/**
 * Mulberry32 is a simple generator with a 32-bit state, but is 
 * extremely fast and has good quality
 * 
 * @param {*} a 
 * @returns 
 */
gHelper.mulberry32 = function(a) {
    return function() {
      var t = a += 0x6D2B79F5;
      t = Math.imul(t ^ t >>> 15, t | 1);
      t ^= t + Math.imul(t ^ t >>> 7, t | 61);
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    }
}

/**
 * Pascal's Triangle.
 * 
 * @param {number} numRows  Number of rows in the triangle.
 * @returns 
 */
gHelper.Pascals = function(numRows) {
    if (numRows === 0) return [];
    if (numRows === 1) return [[1]];
    let result = [];
    for (let row = 1; row <= numRows; row++) {
        let arr = [];
        for (let col = 0; col < row; col++) {
            if (col === 0 || col === row - 1) {
                arr.push(1);
            } else {
                arr.push((result[row-2][col-1] + result[row-2][col]));
            }
        }
        result.push(arr);
    }
    return result;
}

/**
 * Random string generator.
 * 
 * @param {number} length   Length of the string.
 * 
 * @returns {string}
 */
gHelper.RandomString = function(length) {
    const availableChars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
    let randomString = '';
    for(let i = 0; i < length; i++) {
        randomString += availableChars[Math.floor(Math.random() * availableChars.length)];
    }
    return randomString;
}

/**
 * Clamps a value between a min and max.
 *
 * @param {number} num  The number to clamp.
 * @param {number} min  The minimum value.
 * @param {number} max  The maximum value.
 *
 * @returns {number}
 */
gHelper.Clamp = function(num, min, max) {
    return Math.min(Math.max(num, min), max);
}

// =============================================================================
// #region GDK SERVER-DETERMINED OUTCOME HELPERS
// =============================================================================

/**
 * Stores the server-provided path for the current ball drop.
 * Each element is 0 (left) or 1 (right) for each row of pegs.
 * null means no server path -- use local PRNG fallback.
 */
gHelper.serverPath = null;

/**
 * Index into the server path array, incremented as ball passes each row.
 */
gHelper.serverPathIndex = 0;

/**
 * The server-specified target landing slot index (0-based from left).
 * null means no specific target.
 */
gHelper.serverTargetSlot = null;

/**
 * The server-specified multiplier for the current drop.
 * null means use the multiplier from the odds table.
 */
gHelper.serverMultiplier = null;

/**
 * The server-specified win amount for the current drop.
 * null means calculate from multiplier * bet.
 */
gHelper.serverWinAmount = null;

/**
 * Sets the server-determined outcome for the next ball drop.
 *
 * @param {Object} outcome - Server outcome data
 * @param {number} [outcome.targetSlot] - Landing slot index (0-based from left)
 * @param {number} [outcome.multiplier] - Win multiplier
 * @param {number} [outcome.winAmount] - Total win amount
 * @param {Array<number>} [outcome.path] - Array of 0/1 (left/right) per peg row
 */
gHelper.SetServerOutcome = function(outcome) {
    if (!outcome) {
        gHelper.ClearServerOutcome();
        return;
    }

    gHelper.serverTargetSlot = (outcome.targetSlot !== undefined && outcome.targetSlot !== null)
        ? outcome.targetSlot : null;
    gHelper.serverMultiplier = (outcome.multiplier !== undefined && outcome.multiplier !== null)
        ? outcome.multiplier : null;
    gHelper.serverWinAmount = (outcome.winAmount !== undefined && outcome.winAmount !== null)
        ? outcome.winAmount : null;

    if (outcome.path && Array.isArray(outcome.path) && outcome.path.length > 0) {
        gHelper.serverPath = outcome.path;
    } else if (gHelper.serverTargetSlot !== null) {
        // Generate a path that leads to the target slot
        gHelper.serverPath = gHelper.GeneratePathToSlot(
            gHelper.serverTargetSlot, game.pinCount
        );
    } else {
        gHelper.serverPath = null;
    }

    gHelper.serverPathIndex = 0;
}

/**
 * Clears the server-determined outcome. Falls back to local PRNG.
 */
gHelper.ClearServerOutcome = function() {
    gHelper.serverPath = null;
    gHelper.serverPathIndex = 0;
    gHelper.serverTargetSlot = null;
    gHelper.serverMultiplier = null;
    gHelper.serverWinAmount = null;
}

/**
 * Generates a left/right path array that guides a ball to a specific
 * landing slot on a Plinko board.
 *
 * The ball starts at the center. Each peg row deflects it left (0) or right (1).
 * After (n-3) rows of pegs (rows 3..n), the ball lands in one of (n-1) slots.
 * The landing slot index = number of right deflections.
 *
 * To reach a specific slot, we need exactly `targetSlot` rights out of (n-3) choices.
 * We distribute them randomly across the rows for natural-looking animation.
 *
 * @param {number} targetSlot  Target slot index (0 = leftmost, n-2 = rightmost)
 * @param {number} pinCount    Total pin rows (e.g. 16)
 * @returns {Array<number>}    Array of 0s (left) and 1s (right)
 */
gHelper.GeneratePathToSlot = function(targetSlot, pinCount) {
    var totalRows = pinCount - 2; // peg rows that affect deflection (rows 3..n)
    var rightsNeeded = Math.max(0, Math.min(targetSlot, totalRows));

    // Create array with exactly `rightsNeeded` 1s and rest 0s
    var path = [];
    for (var i = 0; i < totalRows; i++) {
        path.push(i < rightsNeeded ? 1 : 0);
    }

    // Fisher-Yates shuffle for natural-looking path
    for (var i = path.length - 1; i > 0; i--) {
        var j = Math.floor(Math.random() * (i + 1));
        var temp = path[i];
        path[i] = path[j];
        path[j] = temp;
    }

    return path;
}

/**
 * Returns the next direction from the server path (0=left, 1=right),
 * or null if no server path is active / path exhausted.
 *
 * @returns {number|null}
 */
gHelper.GetNextServerDirection = function() {
    if (!gHelper.serverPath || gHelper.serverPathIndex >= gHelper.serverPath.length) {
        return null;
    }
    var direction = gHelper.serverPath[gHelper.serverPathIndex];
    gHelper.serverPathIndex++;
    return direction;
}

/**
 * Returns true if a server-determined outcome is currently active.
 *
 * @returns {boolean}
 */
gHelper.HasServerOutcome = function() {
    return gHelper.serverPath !== null || gHelper.serverTargetSlot !== null;
}

// #endregion
// =============================================================================