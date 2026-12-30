import fs from "fs";
import path from "path";
import { execFileSync } from "child_process";
import { blockClass } from "../../src/vm/extensions/block/index.js";
import { toStageX, toStageY } from "../../src/vm/extensions/block/stage-coordinates.js";
import translations from "../../src/vm/extensions/block/translations.json";
import entryTranslations from "../../src/gui/lib/libraries/extensions/entry/translations.json";

const ROOT = path.resolve(__dirname, "../..");
const MODULE_URL = "https://asondemita.github.io/xcx-ai-hand/dist/aiHand.mjs";

describe("blockClass", () => {
    const makeRuntime = (mirror = true) => ({
        formatMessage: function (msg) {
            return msg.default;
        },
        ioDevices: { video: { mirror } }
    });

    // A hand whose 21 landmarks all sit at the given normalized position.
    const hand = (x, y) => Array.from({ length: 21 }, () => ({ x, y, z: 0 }));

    // The gesture list MediaPipe gives for one hand.
    const gesture = categoryName => [{ categoryName, score: 0.9 }];

    // A renderer and a document that record what the overlay draws.
    const makeDrawingRuntime = () => {
        const calls = { arc: 0, lineTo: 0, clearRect: 0 };
        const ctx = {
            clearRect: () => { calls.clearRect++; },
            beginPath: () => {},
            moveTo: () => {},
            lineTo: () => { calls.lineTo++; },
            stroke: () => {},
            fill: () => {},
            arc: () => { calls.arc++; }
        };
        const runtime = makeRuntime(false);
        runtime.renderer = {
            createBitmapSkin: jest.fn(() => 7),
            createDrawable: jest.fn(() => 8),
            updateDrawableSkinId: jest.fn(),
            updateBitmapSkin: jest.fn()
        };
        runtime.requestRedraw = jest.fn();
        global.document = {
            createElement: () => ({ width: 0, height: 0, getContext: () => ctx })
        };
        return { runtime, calls };
    };

    afterEach(() => {
        delete global.document;
    });

    test("should create an instance of blockClass", () => {
        const block = new blockClass(makeRuntime());
        expect(block).toBeInstanceOf(blockClass);
    });

    test("getInfo returns the extension id and the hand blocks in order", () => {
        const block = new blockClass(makeRuntime());
        const info = block.getInfo();
        expect(info.id).toBe("aiHand");
        expect(blockClass.EXTENSION_ID).toBe("aiHand");
        expect(info.blocks.map(item => (typeof item === "object" ? item.opcode : item))).toEqual([
            "videoToggle",
            "setVideoTransparency",
            "---",
            "startDetection",
            "stopDetection",
            "setLandmarksVisible",
            "isFound",
            "---",
            "handPosition",
            "whenGesture",
            "isGesture"
        ]);
        expect(Object.keys(info.menus).sort()).toEqual(
            ["axisMenu", "gestureMenu", "handPartMenu", "showHideMenu", "videoStateMenu"]);
        expect(info.blockIconURI).toBeDefined();
        expect(info.menuIconURI).toBeDefined();
    });

    test("start, stop and found take no argument; no block asks for a kind or a number", () => {
        const info = new blockClass(makeRuntime()).getInfo();
        const blocks = info.blocks.filter(item => typeof item === "object");
        ["startDetection", "stopDetection", "isFound"].forEach(opcode => {
            const definition = blocks.find(item => item.opcode === opcode);
            expect(Object.keys(definition.arguments || {})).toEqual([]);
            expect(definition.text).not.toMatch(/\[/);
        });
        blocks.forEach(item => {
            ["KIND", "PERSON", "NUMBER", "HAND", "SIDE"].forEach(name => {
                expect(Object.keys(item.arguments || {})).not.toContain(name);
            });
        });
        expect(blocks.map(item => item.opcode)).not.toContain("handCount");
        expect(info.menus.kindMenu).toBeUndefined();
    });

    test("every block has a method and every menu has an items method", () => {
        const block = new blockClass(makeRuntime());
        const info = block.getInfo();
        info.blocks
            .filter(b => typeof b === "object")
            .forEach(b => {
                expect(typeof block[b.opcode]).toBe("function");
                Object.values(b.arguments || {}).forEach(arg => {
                    if (!arg.menu) return;
                    expect(info.menus[arg.menu]).toBeDefined();
                    // the default is one of the menu values
                    expect(block[info.menus[arg.menu].items]().map(item => item.value))
                        .toContain(arg.defaultValue);
                });
            });
        Object.values(info.menus).forEach(menu => {
            const items = block[menu.items]();
            expect(items.length).toBeGreaterThan(0);
            items.forEach(item => expect(typeof item.value).toBe("string"));
        });
    });

    test("the part menu lists the five fingertips and the wrist, and accepts a number block", () => {
        const block = new blockClass(makeRuntime());
        const info = block.getInfo();
        const items = block.getHandPartMenu();
        expect(items.map(item => item.text)).toEqual(["人差し指", "親指", "中指", "薬指", "小指", "手首"]);
        expect(items.map(item => item.value)).toEqual(["8", "4", "12", "16", "20", "0"]);
        expect(info.menus.handPartMenu.acceptReporters).toBe(true);
        expect(info.menus.axisMenu.acceptReporters).toBe(false);
        expect(block.getAxisMenu().map(item => item.value)).toEqual(["x", "y"]);
        expect(block.getVideoStateMenu().map(item => item.value)).toEqual(["on", "off", "on-flipped"]);
    });

    test("the shape menu lists rock, scissors, paper and three more", () => {
        const block = new blockClass(makeRuntime());
        const info = block.getInfo();
        const items = block.getGestureMenu();
        expect(items.map(item => item.text)).toEqual(
            ["グー", "チョキ", "パー", "指さし", "親指を上げる", "親指を下げる"]);
        expect(items.map(item => item.value)).toEqual(
            ["rock", "scissors", "paper", "pointingUp", "thumbUp", "thumbDown"]);
        expect(info.menus.gestureMenu.acceptReporters).toBe(false);
    });

    test("every message id has en / ja / ja-Hira translations, and nothing else is translated", () => {
        const runtime = makeRuntime();
        const ids = new Set();
        runtime.formatMessage = msg => {
            ids.add(msg.id);
            return msg.default;
        };
        // formatMessage in the module is replaced by the constructor.
        const collector = new blockClass(runtime);
        const info = collector.getInfo();
        Object.values(info.menus).forEach(menu => collector[menu.items]());
        // 1 name + 9 blocks + 3 video states + 2 show/hide + 2 axes + 6 parts + 6 shapes
        expect(ids.size).toBe(29);
        ids.forEach(id => expect(id).toMatch(/^aiHand\./));
        ["en", "ja", "ja-Hira"].forEach(locale => {
            ids.forEach(id => {
                expect(translations[locale]).toHaveProperty([id]);
            });
            // no message of the body / face / object blocks is left over
            expect(Object.keys(translations[locale]).sort()).toEqual([...ids].sort());
        });
        expect(Object.keys(translations).sort()).toEqual(["en", "ja", "ja-Hira"]);
    });

    test("the extension is named for the hand, in every language", () => {
        expect(blockClass.EXTENSION_NAME).toBe("AIカメラ（手）");
        expect(translations.ja["aiHand.name"]).toBe("AIカメラ（手）");
        expect(translations["ja-Hira"]["aiHand.name"]).toBe("AIカメラ（て）");
        expect(translations.en["aiHand.name"]).toBe("AI Camera Hand");
        expect(entryTranslations.ja["aiHand.entry.name"]).toBe("AIカメラ（手）");
        expect(entryTranslations["ja-Hira"]["aiHand.entry.name"]).toBe("AIカメラ（て）");
        expect(entryTranslations.en["aiHand.entry.name"]).toBe("AI Camera Hand");
        ["en", "ja", "ja-Hira"].forEach(locale => {
            expect(entryTranslations[locale]["aiHand.entry.description"]).toMatch(/MediaPipe/);
        });
        expect(translations.ja["aiHand.handPosition"]).toMatch(/^手の/);
    });

    test("WASM version matches the bundled @mediapipe/tasks-vision", () => {
        const pkg = JSON.parse(fs.readFileSync(
            path.join(ROOT, "node_modules/@mediapipe/tasks-vision/package.json"), "utf-8"));
        expect(blockClass.TASKS_VISION_VERSION).toBe(pkg.version);
    });

    test("normalized coordinates convert to stage coordinates", () => {
        // not mirrored: image left edge is stage left edge
        expect(toStageX(0, false)).toBe(-240);
        expect(toStageX(1, false)).toBe(240);
        // mirrored: image left edge is stage right edge
        expect(toStageX(0, true)).toBe(240);
        expect(toStageX(1, true)).toBe(-240);
        expect(toStageX(0.5, true)).toBeCloseTo(0);
        // image top is stage top
        expect(toStageY(0)).toBe(180);
        expect(toStageY(1)).toBe(-180);
    });

    test("nothing is found and positions are empty before anything is detected", () => {
        const block = new blockClass(makeRuntime());
        expect(block.isFound()).toBe(false);
        expect(block.isFound({})).toBe(false);
        expect(block.handPosition({ PART: "8", AXIS: "x" })).toBe("");
        expect(block.handPosition({ PART: "0", AXIS: "y" })).toBe("");
        expect(block.isGesture({ GESTURE: "rock" })).toBe(false);
    });

    test("a hand is found while it is detected", () => {
        const block = new blockClass(makeRuntime());
        block._setResult({ landmarks: [hand(0.5, 0.5)] });
        expect(block.isFound()).toBe(true);
        // an empty result, or none at all, clears it
        block._setResult({ landmarks: [] });
        expect(block.isFound()).toBe(false);
        block._setResult({ landmarks: [hand(0.5, 0.5)] });
        block._setResult(undefined);
        expect(block.isFound()).toBe(false);
        expect(block.handPosition({ PART: "8", AXIS: "x" })).toBe("");
    });

    test("positions are stage coordinates of the chosen point of the hand", () => {
        const block = new blockClass(makeRuntime(false));
        const one = hand(0.5, 0.5);
        one[8] = { x: 0.25, y: 0.25, z: 0 };
        block._setResult({ landmarks: [one] });
        expect(block.handPosition({ PART: "8", AXIS: "x" })).toBe(-120);
        expect(block.handPosition({ PART: "8", AXIS: "y" })).toBe(90);
        expect(block.handPosition({ PART: "0", AXIS: "x" })).toBe(0);
        // a number block in the part menu: any landmark number 0..20
        expect(block.handPosition({ PART: 8, AXIS: "x" })).toBe(-120);
        expect(block.handPosition({ PART: "20", AXIS: "y" })).toBe(0);
        expect(block.handPosition({ PART: "21", AXIS: "x" })).toBe("");
        expect(block.handPosition({ PART: "-1", AXIS: "x" })).toBe("");
    });

    test("x follows the mirrored video", () => {
        const block = new blockClass(makeRuntime(true));
        block._setResult({ landmarks: [hand(0.25, 0.75)] });
        expect(block.handPosition({ PART: "8", AXIS: "x" })).toBe(120);
        expect(block.handPosition({ PART: "8", AXIS: "y" })).toBe(-90);
    });

    test("the blocks use the leftmost hand on the mirrored stage", () => {
        const block = new blockClass(makeRuntime(true));
        block._setResult({
            landmarks: [hand(0.1, 0.9), hand(0.9, 0.1)],
            gestures: [gesture("Closed_Fist"), gesture("Open_Palm")]
        });
        // mirrored: the hand at the right of the image (x 0.9) is on the left of the stage
        expect(block._detections).toHaveLength(2);
        expect(block.handPosition({ PART: "8", AXIS: "x" })).toBe(-192);
        expect(block.handPosition({ PART: "8", AXIS: "y" })).toBe(144);
        // the shape goes with its hand
        expect(block.isGesture({ GESTURE: "paper" })).toBe(true);
        expect(block.isGesture({ GESTURE: "rock" })).toBe(false);
    });

    test("the leftmost hand is the target without mirroring too", () => {
        const block = new blockClass(makeRuntime(false));
        block._setResult({
            landmarks: [hand(0.9, 0.1), hand(0.1, 0.9)],
            gestures: [gesture("Closed_Fist"), gesture("Open_Palm")]
        });
        expect(block.handPosition({ PART: "8", AXIS: "x" })).toBe(-192);
        expect(block.handPosition({ PART: "8", AXIS: "y" })).toBe(-144);
        expect(block.isGesture({ GESTURE: "paper" })).toBe(true);
    });

    test("each shape of the menu answers to its MediaPipe gesture only", () => {
        const block = new blockClass(makeRuntime());
        const names = {
            rock: "Closed_Fist",
            scissors: "Victory",
            paper: "Open_Palm",
            pointingUp: "Pointing_Up",
            thumbUp: "Thumb_Up",
            thumbDown: "Thumb_Down"
        };
        const values = block.getGestureMenu().map(item => item.value);
        expect([...values].sort()).toEqual(Object.keys(names).sort());
        values.forEach(value => {
            block._setResult({ landmarks: [hand(0.5, 0.5)], gestures: [gesture(names[value])] });
            values.forEach(other => {
                expect(block.isGesture({ GESTURE: other })).toBe(other === value);
            });
        });
    });

    test("no shape is reported for an unknown shape, a missing list or no hand", () => {
        const block = new blockClass(makeRuntime());
        const all = block.getGestureMenu().map(item => item.value);
        // "None" is what MediaPipe answers for a hand in no known shape
        [gesture("None"), gesture("ILoveYou"), [], undefined].forEach(list => {
            block._setResult({ landmarks: [hand(0.5, 0.5)], gestures: [list] });
            expect(block.isFound()).toBe(true);
            all.forEach(value => expect(block.isGesture({ GESTURE: value })).toBe(false));
        });
        block._setResult({ landmarks: [hand(0.5, 0.5)] });
        all.forEach(value => expect(block.isGesture({ GESTURE: value })).toBe(false));
        // a value that is not in the menu
        block._setResult({ landmarks: [hand(0.5, 0.5)], gestures: [gesture("Closed_Fist")] });
        expect(block.isGesture({ GESTURE: "Closed_Fist" })).toBe(false);
        expect(block.isGesture({ GESTURE: "" })).toBe(false);
        expect(block.isGesture({})).toBe(false);
        block.stopDetection();
        expect(block.isGesture({ GESTURE: "rock" })).toBe(false);
    });

    test("the block texts do not say \"detect\" in Japanese", () => {
        const info = new blockClass(makeRuntime()).getInfo();
        const text = opcode => info.blocks.find(item => item.opcode === opcode).text;
        expect(text("startDetection")).toBe("手をみつけはじめる");
        expect(text("stopDetection")).toBe("手をみつけるのをやめる");
        expect(text("setLandmarksVisible")).toBe("みつけた点を [MODE]");
        expect(text("isFound")).toBe("手がみつかった");
        expect(text("whenGesture")).toBe("手の形が [GESTURE] のとき");
        expect(text("isGesture")).toBe("手の形が [GESTURE]");
        // the defaults in the code are the Japanese translations
        info.blocks.filter(item => typeof item === "object").forEach(item => {
            expect(translations.ja[`aiHand.${item.opcode}`]).toBe(item.text);
        });
        ["ja", "ja-Hira"].forEach(locale => {
            Object.values(translations[locale]).forEach(message => {
                expect(message).not.toMatch(/検出|けんしゅつ/);
            });
        });
        expect(translations["ja-Hira"]["aiHand.startDetection"]).toBe("てを みつけはじめる");
        expect(translations["ja-Hira"]["aiHand.stopDetection"]).toBe("てを みつけるのをやめる");
        expect(translations["ja-Hira"]["aiHand.setLandmarksVisible"]).toBe("みつけたてんを [MODE]");
        expect(translations["ja-Hira"]["aiHand.isFound"]).toBe("てが みつかった");
        expect(translations["ja-Hira"]["aiHand.whenGesture"]).toBe("てのかたちが [GESTURE] のとき");
        expect(translations["ja-Hira"]["aiHand.isGesture"]).toBe("てのかたちが [GESTURE]");
        expect(translations.en["aiHand.whenGesture"]).toBe("when hand is [GESTURE]");
        expect(translations.en["aiHand.isGesture"]).toBe("hand is [GESTURE] ?");
    });

    test("the hat is true only while the hand makes the chosen shape", () => {
        const block = new blockClass(makeRuntime());
        const info = block.getInfo();
        const hat = info.blocks.find(item => item.opcode === "whenGesture");
        const bool = info.blocks.find(item => item.opcode === "isGesture");
        expect(hat.blockType).toBe("hat");
        // left to the runtime: an extension hat without this key is edge-activated
        expect(hat).not.toHaveProperty("isEdgeActivated");
        // the same menu and default as the boolean block
        expect(hat.arguments).toEqual(bool.arguments);
        expect(hat.arguments.GESTURE.defaultValue).toBe("rock");
        // the hat comes first in its group
        const opcodes = info.blocks.map(item => item.opcode);
        expect(opcodes.indexOf("whenGesture")).toBe(opcodes.indexOf("isGesture") - 1);

        expect(block.whenGesture({ GESTURE: "rock" })).toBe(false);
        block._setResult({ landmarks: [hand(0.5, 0.5)], gestures: [gesture("Open_Palm")] });
        expect(block.whenGesture({ GESTURE: "rock" })).toBe(false);
        expect(block.whenGesture({ GESTURE: "paper" })).toBe(true);
        block._setResult({ landmarks: [hand(0.5, 0.5)], gestures: [gesture("Closed_Fist")] });
        expect(block.whenGesture({ GESTURE: "rock" })).toBe(true);
        expect(block.whenGesture({ GESTURE: "paper" })).toBe(false);
        // no hand, or the detection stopped: false, so the next time is an edge again
        block.stopDetection();
        expect(block.whenGesture({ GESTURE: "rock" })).toBe(false);
    });

    test("the red stop button stops the detection and leaves the video as it is", async () => {
        const { runtime, calls } = makeDrawingRuntime();
        const handlers = {};
        runtime.on = jest.fn((name, handler) => { handlers[name] = handler; });
        runtime.ioDevices.video.enableVideo = jest.fn(() => Promise.resolve());
        runtime.ioDevices.video.disableVideo = jest.fn();
        runtime.ioDevices.video.provider = { video: {} };
        const block = new blockClass(runtime);
        expect(runtime.on).toHaveBeenCalledWith("PROJECT_STOP_ALL", expect.any(Function));
        const task = {};
        block._loadTask = jest.fn(() => {
            block._task = task;
            return Promise.resolve(task);
        });
        await block.startDetection();
        block._setResult({ landmarks: [hand(0.5, 0.5)] });
        block._drawOverlay();
        calls.arc = 0;

        handlers.PROJECT_STOP_ALL();
        expect(block._enabled).toBe(false);
        expect(block.isFound()).toBe(false);
        expect(calls.arc).toBe(0);
        // the video is not touched and the model is kept
        expect(runtime.ioDevices.video.disableVideo).not.toHaveBeenCalled();
        expect(runtime.ioDevices.video.enableVideo).not.toHaveBeenCalled();
        expect(runtime.ioDevices.video.mirror).toBe(false);
        expect(block._task).toBe(task);
        expect(block._landmarksVisible).toBe(true);

        // green flag: stop all first, then the start block
        handlers.PROJECT_STOP_ALL();
        await block.startDetection();
        expect(block._enabled).toBe(true);
    });

    test("a stop while the model is loading keeps the detection off until it is started again", async () => {
        const runtime = makeRuntime();
        const handlers = {};
        runtime.on = (name, handler) => { handlers[name] = handler; };
        runtime.ioDevices.video.provider = { video: {} };
        const block = new blockClass(runtime);
        let finish;
        const loading = new Promise(resolve => { finish = resolve; });
        block._loadTask = jest.fn(() => loading);
        const frames = [];
        global.requestAnimationFrame = callback => { frames.push(callback); };
        try {
            const first = block.startDetection();
            handlers.PROJECT_STOP_ALL();
            finish({});
            await first;
            expect(block._enabled).toBe(false);
            expect(frames).toHaveLength(0);
            await block.startDetection();
            expect(block._enabled).toBe(true);
            expect(frames).toHaveLength(1);
        } finally {
            delete global.requestAnimationFrame;
        }
    });

    test("a runtime without events does not break the extension", () => {
        expect(() => new blockClass({ formatMessage: msg => msg.default })).not.toThrow();
    });

    test("the detected points are shown from the start", () => {
        const { runtime, calls } = makeDrawingRuntime();
        const block = new blockClass(runtime);
        expect(block._landmarksVisible).toBe(true);
        // no block was used: the first result is drawn right away
        block._setResult({ landmarks: [hand(0.5, 0.5)] });
        block._drawOverlay();
        expect(runtime.renderer.createDrawable).toHaveBeenCalledWith("pen");
        expect(calls.arc).toBe(21);
        expect(calls.lineTo).toBeGreaterThan(0);
        expect(runtime.renderer.updateBitmapSkin).toHaveBeenCalled();
    });

    test("the points can be hidden and shown again", () => {
        const { runtime, calls } = makeDrawingRuntime();
        const block = new blockClass(runtime);
        block._setResult({ landmarks: [hand(0.5, 0.5)] });
        block.setLandmarksVisible({ MODE: "hide" });
        expect(block._landmarksVisible).toBe(false);
        expect(calls.arc).toBe(0);
        block._drawOverlay();
        expect(calls.arc).toBe(0);
        block.setLandmarksVisible({ MODE: "show" });
        expect(block._landmarksVisible).toBe(true);
        expect(calls.arc).toBe(21);
        // the menu of the block starts at "hide", the useful choice
        const info = block.getInfo();
        const definition = info.blocks.find(item => item.opcode === "setLandmarksVisible");
        expect(definition.arguments.MODE.defaultValue).toBe("hide");
        expect(block.getShowHideMenu().map(item => item.value)).toEqual(["hide", "show"]);
    });

    test("two hands are both drawn", () => {
        const { runtime, calls } = makeDrawingRuntime();
        const block = new blockClass(runtime);
        block._setResult({ landmarks: [hand(0.3, 0.5), hand(0.7, 0.5)] });
        block._drawOverlay();
        expect(calls.arc).toBe(42);
        // 21 lines join the points of a hand
        expect(calls.lineTo).toBe(42);
    });

    test("nothing is drawn, and no overlay is made, before a hand is found", () => {
        const { runtime } = makeDrawingRuntime();
        const block = new blockClass(runtime);
        block._drawOverlay();
        block.stopDetection();
        expect(runtime.renderer.createDrawable).not.toHaveBeenCalled();
    });

    test("stopping the detection clears the result and the drawing", () => {
        const { runtime, calls } = makeDrawingRuntime();
        const block = new blockClass(runtime);
        block._enabled = true;
        block._setResult({ landmarks: [hand(0.5, 0.5)] });
        block._drawOverlay();
        calls.arc = 0;
        block.stopDetection();
        expect(block._enabled).toBe(false);
        expect(block.isFound()).toBe(false);
        expect(calls.clearRect).toBeGreaterThan(1);
        expect(calls.arc).toBe(0);
    });

    test("starting the detection turns the video on and waits for the model", async () => {
        const runtime = makeRuntime();
        runtime.ioDevices.video.enableVideo = jest.fn(() => Promise.resolve());
        const block = new blockClass(runtime);
        let loaded = false;
        block._loadTask = jest.fn(() => new Promise(resolve => {
            setTimeout(() => {
                loaded = true;
                resolve({});
            }, 10);
        }));
        await block.startDetection();
        expect(loaded).toBe(true);
        expect(block._enabled).toBe(true);
        expect(runtime.ioDevices.video.enableVideo).toHaveBeenCalledTimes(1);
        // the mirroring the video already had is kept
        expect(runtime.ioDevices.video.mirror).toBe(true);
    });

    test("starting the detection leaves a video that is already on alone", async () => {
        const runtime = makeRuntime(false);
        runtime.ioDevices.video.enableVideo = jest.fn(() => Promise.resolve());
        runtime.ioDevices.video.provider = { video: {} };
        const block = new blockClass(runtime);
        block._loadTask = jest.fn(() => Promise.resolve(null));
        await block.startDetection();
        expect(runtime.ioDevices.video.enableVideo).not.toHaveBeenCalled();
        expect(runtime.ioDevices.video.mirror).toBe(false);
    });

    test("a refused camera does not break starting the detection", async () => {
        const runtime = makeRuntime();
        runtime.ioDevices.video.enableVideo = jest.fn(() => Promise.reject(new Error("denied")));
        const block = new blockClass(runtime);
        block._loadTask = jest.fn(() => Promise.resolve(null));
        await expect(block.startDetection()).resolves.toBeUndefined();
    });

    test("the WASM runtime and the model are read from the dist folder of the module", () => {
        const original = blockClass.extensionURL;
        try {
            expect(original).toBe(MODULE_URL);
            expect(blockClass.wasmBaseURL)
                .toBe("https://asondemita.github.io/xcx-ai-hand/dist/tasks-vision-1.3.0/wasm");
            expect(blockClass.modelURL)
                .toBe("https://asondemita.github.io/xcx-ai-hand/dist/models/gesture_recognizer.task");
            // a versioned module uses the same folder
            blockClass.extensionURL = "https://example.org/x/dist/0.1.0/aiHand.mjs";
            expect(blockClass.wasmBaseURL).toBe("https://example.org/x/dist/tasks-vision-1.3.0/wasm");
            expect(blockClass.modelURL).toBe("https://example.org/x/dist/models/gesture_recognizer.task");
            blockClass.extensionURL = "http://localhost:8821/dist/aiHand.mjs";
            expect(blockClass.wasmBaseURL).toBe("http://localhost:8821/dist/tasks-vision-1.3.0/wasm");
            expect(blockClass.modelURL).toBe("http://localhost:8821/dist/models/gesture_recognizer.task");
            // no dist folder to read from: the published one
            ["blob:https://example.org/1234", "https://example.org/aiHand.mjs", "", null].forEach(url => {
                blockClass.extensionURL = url;
                expect(blockClass.modelURL)
                    .toBe("https://asondemita.github.io/xcx-ai-hand/dist/models/gesture_recognizer.task");
                expect(blockClass.wasmBaseURL)
                    .toBe("https://asondemita.github.io/xcx-ai-hand/dist/tasks-vision-1.3.0/wasm");
            });
        } finally {
            blockClass.extensionURL = original;
        }
    });

    test("the WASM runtime and the model are in dist", () => {
        const dist = path.join(ROOT, "dist");
        const wasm = path.join(dist, `tasks-vision-${blockClass.TASKS_VISION_VERSION}`, "wasm");
        const source = path.join(ROOT, "node_modules/@mediapipe/tasks-vision/wasm");
        const files = fs.readdirSync(source);
        expect(files).toHaveLength(4);
        files.forEach(file => {
            expect(fs.statSync(path.join(wasm, file)).size).toBe(fs.statSync(path.join(source, file)).size);
        });
        const model = path.join(dist, "models", blockClass.modelURL.split("/").pop());
        expect(fs.statSync(model).size).toBeGreaterThan(1000000);
        // only the hand model is shipped
        expect(fs.readdirSync(path.join(dist, "models"))).toEqual(["gesture_recognizer.task"]);
    });

    test("no other host is named in the sources", () => {
        const sources = [
            "src/vm/extensions/block/index.js",
            "src/vm/extensions/block/stage-coordinates.js",
            "src/vm/extensions/block/translations.json",
            "src/gui/lib/libraries/extensions/entry/index.jsx",
            "src/gui/lib/libraries/extensions/entry/translations.json",
            "scripts/bundle-assets.mjs",
            "scripts/make-sample-project.py"
        ];
        sources.forEach(file => {
            const code = fs.readFileSync(path.join(ROOT, file), "utf-8");
            expect(code).not.toMatch(/jsdelivr|googleapis|gstatic|unpkg|cdnjs/);
            (code.match(/https?:\/\/[A-Za-z0-9.-]+/g) || []).forEach(url => {
                expect(["https://asondemita.github.io", "http://www.w3.org"]).toContain(url);
            });
        });
    });

    test("the built module names no other host and sends no usage metrics", () => {
        const file = path.join(ROOT, "dist/aiHand.mjs");
        // The module is built before a release (npm version); skip on a fresh checkout without it.
        if (!fs.existsSync(file)) return;
        [file, `${file}.map`].forEach(name => {
            const code = fs.readFileSync(name, "utf-8");
            expect(code).not.toMatch(/jsdelivr|gstatic|unpkg|cdnjs/);
            // MediaPipe's metrics endpoint and the timer that posts to it are patched out
            expect(code).not.toMatch(/odml\.pa/);
            expect(code).not.toMatch(/https?:\/\/[A-Za-z0-9.-]*googleapis/);
            expect(code).not.toMatch(/setInterval\(/);
        });
        const code = fs.readFileSync(file, "utf-8");
        // The only hosts named: the one the extension is published on, and
        // a link in a comment of scratch-vm's color utility (never fetched).
        // Protobuf type names ("type.googleapis.com/...") have no scheme
        // and are not addresses.
        const hosts = new Set(code.match(/https?:\/\/[A-Za-z0-9.-]+/g) || []);
        expect([...hosts].sort()).toEqual(["https://asondemita.github.io", "https://stackoverflow.com"]);
        expect(code).toMatch(/\* https:\/\/stackoverflow\.com/);
        expect(code.split("https://stackoverflow.com").length).toBe(2);
        // the library as installed is the one the build patches
        const library = fs.readFileSync(
            path.join(ROOT, "node_modules/@mediapipe/tasks-vision/vision_bundle.mjs"), "utf-8");
        expect(library.split("odml.pa.googleapis.com").length).toBe(2);
        // nothing of the body / face / object detectors is asked for
        expect(code).not.toMatch(/pose_landmarker_lite\.task|face_landmarker\.task|efficientdet/);
        expect(code).toMatch(/gesture_recognizer\.task/);
    });

    test("the sample project uses only blocks and menu values that exist", () => {
        const file = path.join(ROOT, "projects/hand-tracking.sb3");
        const project = JSON.parse(execFileSync("unzip", ["-p", file, "project.json"]).toString());
        expect(project.extensions).toEqual(["aiHand"]);
        expect(project.extensionURLs).toEqual([["aiHand", MODULE_URL]]);
        const block = new blockClass(makeRuntime());
        const info = block.getInfo();
        const all = Object.values(project.targets[1].blocks);
        // every block is a standard one or one of this extension
        all.forEach(item => {
            expect(item.opcode).toMatch(/^(event|control|looks|motion|aiHand)_/);
        });
        const used = all.filter(item => item.opcode.startsWith("aiHand_"));
        expect(used.map(item => item.opcode)).toEqual(expect.arrayContaining([
            "aiHand_startDetection", "aiHand_isFound", "aiHand_handPosition", "aiHand_menu_handPartMenu"
        ]));
        // the points are shown from the start: the sample does not turn them on
        expect(used.map(item => item.opcode)).not.toContain("aiHand_setLandmarksVisible");
        used.forEach(item => {
            const opcode = item.opcode.replace("aiHand_", "");
            if (opcode.startsWith("menu_")) {
                const menu = opcode.replace("menu_", "");
                const values = block[info.menus[menu].items]().map(entry => entry.value);
                expect(item.shadow).toBe(true);
                expect(values).toContain(item.fields[menu][0]);
                // the ball follows the index finger
                expect(item.fields[menu][0]).toBe("8");
                return;
            }
            const definition = info.blocks.find(entry => entry.opcode === opcode);
            expect(definition).toBeDefined();
            Object.keys(item.fields).forEach(name => {
                const menu = info.menus[definition.arguments[name].menu];
                expect(menu.acceptReporters).toBe(false);
                expect(block[menu.items]().map(entry => entry.value)).toContain(item.fields[name][0]);
            });
            Object.keys(item.inputs).forEach(name => {
                expect(definition.arguments[name]).toBeDefined();
            });
        });
        // every costume named in the project is in the file
        const listed = execFileSync("unzip", ["-Z1", file]).toString().split("\n");
        project.targets.forEach(target => target.costumes.forEach(costume => {
            expect(listed).toContain(costume.md5ext);
        }));
    });

    test("turning the video off clears detections", () => {
        const runtime = makeRuntime();
        runtime.ioDevices.video.disableVideo = jest.fn();
        const block = new blockClass(runtime);
        block._setResult({ landmarks: [hand(0.5, 0.5)] });
        block.videoToggle({ VIDEO_STATE: "off" });
        expect(runtime.ioDevices.video.disableVideo).toHaveBeenCalled();
        expect(block.isFound()).toBe(false);
    });

    test("video on mirrors, flipped does not, and a refused camera is not an error", async () => {
        const runtime = makeRuntime();
        runtime.ioDevices.video.enableVideo = jest.fn(() => Promise.reject(new Error("denied")));
        const block = new blockClass(runtime);
        await expect(block.videoToggle({ VIDEO_STATE: "on-flipped" })).resolves.toBeUndefined();
        expect(runtime.ioDevices.video.mirror).toBe(false);
        await block.videoToggle({ VIDEO_STATE: "on" });
        expect(runtime.ioDevices.video.mirror).toBe(true);
    });

    test("video transparency is clamped to 0..100", () => {
        const runtime = makeRuntime();
        runtime.ioDevices.video.setPreviewGhost = jest.fn();
        const block = new blockClass(runtime);
        block.setVideoTransparency({ TRANSPARENCY: 150 });
        expect(runtime.ioDevices.video.setPreviewGhost).toHaveBeenLastCalledWith(100);
        block.setVideoTransparency({ TRANSPARENCY: -5 });
        expect(runtime.ioDevices.video.setPreviewGhost).toHaveBeenLastCalledWith(0);
    });

    test("blocks do not throw without a video device or a renderer", () => {
        const block = new blockClass({ formatMessage: msg => msg.default });
        expect(() => block.videoToggle({ VIDEO_STATE: "on" })).not.toThrow();
        expect(() => block.setVideoTransparency({ TRANSPARENCY: 50 })).not.toThrow();
        expect(() => block.setLandmarksVisible({ MODE: "show" })).not.toThrow();
        block._setResult({ landmarks: [hand(0.5, 0.5)] });
        expect(() => block._drawOverlay()).not.toThrow();
        expect(() => block.stopDetection()).not.toThrow();
    });
});
