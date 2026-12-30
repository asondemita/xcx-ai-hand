import {FilesetResolver, GestureRecognizer} from '@mediapipe/tasks-vision';
import BlockType from '../../extension-support/block-type';
import ArgumentType from '../../extension-support/argument-type';
import Cast from '../../util/cast';
import {STAGE_WIDTH, STAGE_HEIGHT, toStageX, toStageY} from './stage-coordinates';
import translations from './translations.json';
import blockIcon from './block-icon.svg';
import menuIcon from './menu-icon.svg';

/**
 * Formatter which is used for translation.
 * This will be replaced which is used in the runtime.
 * @param {object} messageData - format-message object
 * @returns {string} - message for the locale
 */
let formatMessage = messageData => messageData.default;

/**
 * Setup format-message for this extension.
 */
const setupTranslations = () => {
    if (typeof formatMessage.setup !== 'function') return;
    const localeSetup = formatMessage.setup();
    if (localeSetup && localeSetup.translations[localeSetup.locale]) {
        Object.assign(
            localeSetup.translations[localeSetup.locale],
            translations[localeSetup.locale]
        );
    }
};

const EXTENSION_ID = 'aiHand';

/**
 * URL to get this extension as a module.
 * When it was loaded as a module, 'extensionURL' will be replaced a URL which is retrieved from.
 * @type {string}
 */
let extensionURL = 'https://asondemita.github.io/xcx-ai-hand/dist/aiHand.mjs';

/**
 * The `dist/` folder this extension is published in. The WASM runtime and
 * the model are read from it when the module was loaded from somewhere
 * that has no `dist/` folder (a local file, for example).
 * @type {string}
 */
const DEFAULT_ASSET_BASE_URL = 'https://asondemita.github.io/xcx-ai-hand/dist/';

/**
 * Version of @mediapipe/tasks-vision whose WASM runtime is fetched. It must
 * be the version bundled into this module (see package.json); a unit test
 * checks that the two agree.
 * @type {string}
 */
const TASKS_VISION_VERSION = '1.3.0';

/**
 * File name of the hand model in the `models/` folder.
 * @type {string}
 */
const MODEL_FILE = 'gesture_recognizer.task';

/**
 * The folder holding the WASM runtime and the model: the `dist/` folder the
 * module was loaded from, so that no other host is needed (school filters
 * often block CDNs). It is the same for `dist/aiHand.mjs` and for a
 * versioned `dist/1.2.3/aiHand.mjs`.
 * @param {string} moduleURL - URL the extension module was loaded from.
 * @returns {string} - URL of the `dist/` folder, ending with a slash.
 */
const assetBaseURL = moduleURL => {
    const url = String(moduleURL || '');
    const at = url.lastIndexOf('/dist/');
    if (!/^https?:\/\//.test(url) || at < 0) return DEFAULT_ASSET_BASE_URL;
    return url.slice(0, at + '/dist/'.length);
};

/**
 * @param {string} moduleURL - URL the extension module was loaded from.
 * @returns {string} - folder of the WASM runtime (too large to bundle into
 *   the module). The folder name carries the version, so modules of older
 *   versions keep finding the runtime they were built for.
 */
const wasmBaseURL = moduleURL =>
    `${assetBaseURL(moduleURL)}tasks-vision-${TASKS_VISION_VERSION}/wasm`;

/**
 * @param {string} moduleURL - URL the extension module was loaded from.
 * @returns {string} - URL of the hand model.
 */
const modelURL = moduleURL => `${assetBaseURL(moduleURL)}models/${MODEL_FILE}`;

/**
 * Maximum number of hands detected at once. The blocks always report the
 * first one (the leftmost on the stage).
 * @type {number}
 */
const MAX_HANDS = 2;

/**
 * Video states, the same values as the video sensing extension.
 */
const VideoState = {
    OFF: 'off',
    ON: 'on',
    ON_FLIPPED: 'on-flipped'
};

/**
 * Menu items for landmark indices: the tip of each finger and the wrist.
 */
const HAND_PARTS = [
    {value: 8, id: 'aiHand.handPart.indexFinger', default: '人差し指'},
    {value: 4, id: 'aiHand.handPart.thumb', default: '親指'},
    {value: 12, id: 'aiHand.handPart.middleFinger', default: '中指'},
    {value: 16, id: 'aiHand.handPart.ringFinger', default: '薬指'},
    {value: 20, id: 'aiHand.handPart.pinky', default: '小指'},
    {value: 0, id: 'aiHand.handPart.wrist', default: '手首'}
];

/**
 * Hand shapes. `category` is the name the MediaPipe gesture recognizer gives
 * the shape.
 * @type {Array}
 */
const GESTURES = [
    {value: 'rock', id: 'aiHand.gesture.rock', default: 'グー', category: 'Closed_Fist'},
    {value: 'scissors', id: 'aiHand.gesture.scissors', default: 'チョキ', category: 'Victory'},
    {value: 'paper', id: 'aiHand.gesture.paper', default: 'パー', category: 'Open_Palm'},
    {value: 'pointingUp', id: 'aiHand.gesture.pointingUp', default: '指さし', category: 'Pointing_Up'},
    {value: 'thumbUp', id: 'aiHand.gesture.thumbUp', default: '親指を上げる', category: 'Thumb_Up'},
    {value: 'thumbDown', id: 'aiHand.gesture.thumbDown', default: '親指を下げる', category: 'Thumb_Down'}
];

/**
 * Landmark (the wrist) used to order hands from the left of the stage to the
 * right, so that the first one does not change when MediaPipe reorders its
 * output.
 * @type {number}
 */
const ORDER_LANDMARK = 0;

/**
 * Color of the landmark overlay.
 * @type {string}
 */
const OVERLAY_COLOR = '#d500f9';

/**
 * The overlay canvas is drawn at twice the stage size to stay sharp.
 * @type {number}
 */
const OVERLAY_SCALE = 2;

const round1 = value => Math.round(value * 10) / 10;

/**
 * Scratch 3.0 blocks which detect hands in the camera video with MediaPipe.
 */
class ExtensionBlocks {
    /**
     * A translation object which is used in this class.
     * @param {FormatObject} formatter - translation object
     */
    static set formatMessage (formatter) {
        formatMessage = formatter;
        if (formatMessage) setupTranslations();
    }

    /**
     * @return {string} - the name of this extension.
     */
    static get EXTENSION_NAME () {
        return formatMessage({
            id: 'aiHand.name',
            default: 'AIカメラ（手）',
            description: 'name of the extension'
        });
    }

    /**
     * @return {string} - the ID of this extension.
     */
    static get EXTENSION_ID () {
        return EXTENSION_ID;
    }

    /**
     * @return {string} - version of the MediaPipe WASM runtime this extension loads.
     */
    static get TASKS_VISION_VERSION () {
        return TASKS_VISION_VERSION;
    }

    /**
     * @return {string} - folder the WASM runtime is read from.
     */
    static get wasmBaseURL () {
        return wasmBaseURL(extensionURL);
    }

    /**
     * @return {string} - URL the hand model is read from.
     */
    static get modelURL () {
        return modelURL(extensionURL);
    }

    /**
     * URL to get this extension.
     * @type {string}
     */
    static get extensionURL () {
        return extensionURL;
    }

    /**
     * Set URL to get this extension.
     * The extensionURL will be changed to the URL of the loading server.
     * @param {string} url - URL
     */
    static set extensionURL (url) {
        extensionURL = url;
    }

    /**
     * Construct a set of blocks for the AI Camera Hand extension.
     * @param {Runtime} runtime - the Scratch 3.0 runtime.
     */
    constructor (runtime) {
        /**
         * The Scratch 3.0 runtime.
         * @type {Runtime}
         */
        this.runtime = runtime;

        if (runtime.formatMessage) {
            // Replace 'formatMessage' to a formatter which is used in the runtime.
            formatMessage = runtime.formatMessage;
        }

        // Whether the detector is running.
        this._enabled = false;

        // Latest detected hands, ordered left to right on the stage.
        // Each item: {landmarks: [{x, y}] (normalized), gesture: category name}.
        this._detections = [];

        // The loaded MediaPipe task and its in-flight load promise.
        this._task = null;
        this._taskPromise = null;
        this._filesetPromise = null;

        // Detection loop state.
        this._loopScheduled = false;
        this._lastVideoTime = -1;
        this._lastTimestamp = 0;

        // Landmark overlay (created lazily on first use). The detected
        // points are shown from the start; a block can hide them.
        this._landmarksVisible = true;
        this._overlayCanvas = null;
        this._overlayCtx = null;
        this._overlaySkinId = null;
        this._overlayDrawableId = null;

        // The red stop button stops the detection too, the same way as the
        // stop block: the video stays on and the loaded model is kept.
        // (The green flag stops everything first; the start block that
        // follows turns the detection on again.)
        if (typeof runtime.on === 'function') {
            runtime.on('PROJECT_STOP_ALL', () => this.stopDetection());
        }
    }

    /**
     * @returns {object} metadata for this extension and its blocks.
     */
    getInfo () {
        setupTranslations();
        return {
            id: ExtensionBlocks.EXTENSION_ID,
            name: ExtensionBlocks.EXTENSION_NAME,
            extensionURL: ExtensionBlocks.extensionURL,
            blockIconURI: blockIcon,
            menuIconURI: menuIcon,
            showStatusButton: false,
            blocks: [
                {
                    opcode: 'videoToggle',
                    blockType: BlockType.COMMAND,
                    text: formatMessage({
                        id: 'aiHand.videoToggle',
                        default: 'ビデオを [VIDEO_STATE] にする',
                        description: 'turn the camera video on or off'
                    }),
                    arguments: {
                        VIDEO_STATE: {
                            type: ArgumentType.STRING,
                            menu: 'videoStateMenu',
                            defaultValue: VideoState.ON
                        }
                    }
                },
                {
                    opcode: 'setVideoTransparency',
                    blockType: BlockType.COMMAND,
                    text: formatMessage({
                        id: 'aiHand.setVideoTransparency',
                        default: 'ビデオの透明度を [TRANSPARENCY] にする',
                        description: 'set the transparency of the video preview'
                    }),
                    arguments: {
                        TRANSPARENCY: {type: ArgumentType.NUMBER, defaultValue: 50}
                    }
                },
                '---',
                {
                    opcode: 'startDetection',
                    blockType: BlockType.COMMAND,
                    text: formatMessage({
                        id: 'aiHand.startDetection',
                        default: '手をみつけはじめる',
                        description: 'start detecting hands'
                    })
                },
                {
                    opcode: 'stopDetection',
                    blockType: BlockType.COMMAND,
                    text: formatMessage({
                        id: 'aiHand.stopDetection',
                        default: '手をみつけるのをやめる',
                        description: 'stop detecting hands'
                    })
                },
                {
                    opcode: 'setLandmarksVisible',
                    blockType: BlockType.COMMAND,
                    text: formatMessage({
                        id: 'aiHand.setLandmarksVisible',
                        default: 'みつけた点を [MODE]',
                        description: 'show or hide the detected landmarks on the stage'
                    }),
                    arguments: {
                        // The points are shown from the start, so the block
                        // is first of all the way to hide them.
                        MODE: {type: ArgumentType.STRING, menu: 'showHideMenu', defaultValue: 'hide'}
                    }
                },
                {
                    opcode: 'isFound',
                    blockType: BlockType.BOOLEAN,
                    text: formatMessage({
                        id: 'aiHand.isFound',
                        default: '手がみつかった',
                        description: 'whether a hand is in view'
                    })
                },
                '---',
                {
                    opcode: 'handPosition',
                    blockType: BlockType.REPORTER,
                    text: formatMessage({
                        id: 'aiHand.handPosition',
                        default: '手の [PART] の [AXIS]',
                        description: 'stage position of a hand landmark'
                    }),
                    arguments: {
                        PART: {type: ArgumentType.STRING, menu: 'handPartMenu', defaultValue: '8'},
                        AXIS: {type: ArgumentType.STRING, menu: 'axisMenu', defaultValue: 'x'}
                    }
                },
                {
                    opcode: 'whenGesture',
                    blockType: BlockType.HAT,
                    text: formatMessage({
                        id: 'aiHand.whenGesture',
                        default: '手の形が [GESTURE] のとき',
                        description: 'runs when the hand comes to make a shape'
                    }),
                    arguments: {
                        GESTURE: {type: ArgumentType.STRING, menu: 'gestureMenu', defaultValue: 'rock'}
                    }
                },
                {
                    opcode: 'isGesture',
                    blockType: BlockType.BOOLEAN,
                    text: formatMessage({
                        id: 'aiHand.isGesture',
                        default: '手の形が [GESTURE]',
                        description: 'whether the hand makes a shape'
                    }),
                    arguments: {
                        GESTURE: {type: ArgumentType.STRING, menu: 'gestureMenu', defaultValue: 'rock'}
                    }
                }
            ],
            menus: {
                videoStateMenu: {acceptReporters: false, items: 'getVideoStateMenu'},
                showHideMenu: {acceptReporters: false, items: 'getShowHideMenu'},
                axisMenu: {acceptReporters: false, items: 'getAxisMenu'},
                // The part menu accepts reporters so any landmark number can be used.
                handPartMenu: {acceptReporters: true, items: 'getHandPartMenu'},
                gestureMenu: {acceptReporters: false, items: 'getGestureMenu'}
            }
        };
    }

    // ---- Menus ----

    /**
     * Build menu items from a list of {value, id, default}.
     * @param {Array} list - menu definitions.
     * @returns {Array} - items for a block menu.
     */
    _menuItems (list) {
        return list.map(item => ({
            text: formatMessage({id: item.id, default: item.default, description: 'menu item'}),
            value: String(item.value)
        }));
    }

    getVideoStateMenu () {
        return this._menuItems([
            {value: VideoState.ON, id: 'aiHand.videoState.on', default: '入'},
            {value: VideoState.OFF, id: 'aiHand.videoState.off', default: '切'},
            {value: VideoState.ON_FLIPPED, id: 'aiHand.videoState.onFlipped', default: '左右反転'}
        ]);
    }

    getShowHideMenu () {
        return this._menuItems([
            {value: 'hide', id: 'aiHand.landmarks.hide', default: '隠す'},
            {value: 'show', id: 'aiHand.landmarks.show', default: '表示する'}
        ]);
    }

    getAxisMenu () {
        return this._menuItems([
            {value: 'x', id: 'aiHand.axis.x', default: 'x座標'},
            {value: 'y', id: 'aiHand.axis.y', default: 'y座標'}
        ]);
    }

    getHandPartMenu () {
        return this._menuItems(HAND_PARTS);
    }

    getGestureMenu () {
        return this._menuItems(GESTURES);
    }

    // ---- Video ----

    /**
     * @returns {?object} - the runtime's video IO device.
     */
    _videoDevice () {
        const devices = this.runtime && this.runtime.ioDevices;
        return (devices && devices.video) || null;
    }

    /**
     * @returns {?HTMLVideoElement} - the camera video element, when it is on.
     */
    _videoElement () {
        const device = this._videoDevice();
        return (device && device.provider && device.provider.video) || null;
    }

    /**
     * @returns {boolean} - whether the stage shows the video mirrored.
     */
    _isMirrored () {
        const device = this._videoDevice();
        return !device || device.mirror !== false;
    }

    /**
     * Turn the camera on (mirrored unless `flipped`).
     * @param {boolean} [flipped] - show the image as the camera sees it.
     * @returns {Promise} - resolves when the video is ready or was refused.
     */
    _enableVideo (flipped = false) {
        const device = this._videoDevice();
        if (!device) return Promise.resolve();
        device.mirror = !flipped;
        const request = device.enableVideo();
        if (!request || typeof request.then !== 'function') return Promise.resolve();
        // A refused camera permission must not break the script.
        return request.catch(() => {});
    }

    videoToggle (args) {
        const state = Cast.toString(args.VIDEO_STATE);
        const device = this._videoDevice();
        if (!device) return;
        if (state === VideoState.OFF) {
            device.disableVideo();
            this._clearDetections();
            return;
        }
        return this._enableVideo(state === VideoState.ON_FLIPPED);
    }

    setVideoTransparency (args) {
        const device = this._videoDevice();
        if (!device) return;
        const transparency = Math.max(0, Math.min(100, Cast.toNumber(args.TRANSPARENCY)));
        device.setPreviewGhost(transparency);
    }

    // ---- Detection ----

    /**
     * @returns {Promise} - resolves to the WASM fileset of the task.
     */
    _loadFileset () {
        if (!this._filesetPromise) {
            this._filesetPromise = FilesetResolver.forVisionTasks(wasmBaseURL(extensionURL))
                .catch(error => {
                    this._filesetPromise = null;
                    throw error;
                });
        }
        return this._filesetPromise;
    }

    /**
     * Create the MediaPipe gesture recognizer (hand landmarks and hand shapes).
     * @param {object} fileset - the WASM fileset.
     * @param {string} delegate - 'GPU' or 'CPU'.
     * @returns {Promise} - resolves to the task.
     */
    _createTask (fileset, delegate) {
        return GestureRecognizer.createFromOptions(fileset, {
            baseOptions: {
                modelAssetPath: modelURL(extensionURL),
                delegate
            },
            runningMode: 'VIDEO',
            numHands: MAX_HANDS
        });
    }

    /**
     * Load the MediaPipe task, on the GPU when possible.
     * @returns {Promise} - resolves to the task, or null when loading failed.
     */
    _loadTask () {
        if (this._task) return Promise.resolve(this._task);
        if (!this._taskPromise) {
            this._taskPromise = this._loadFileset()
                .then(fileset => this._createTask(fileset, 'GPU')
                    .catch(() => this._createTask(fileset, 'CPU')))
                .then(task => {
                    this._task = task;
                    return task;
                })
                .catch(error => {
                    // Forget the failure so the block can be tried again.
                    this._taskPromise = null;
                    // eslint-disable-next-line no-console
                    console.error('AI Camera Hand: failed to load the detector', error);
                    return null;
                });
        }
        return this._taskPromise;
    }

    /**
     * Start the detector. The block waits until the model is loaded, so the
     * blocks after it can use the results right away.
     * @returns {Promise} - resolves when the detector is ready.
     */
    startDetection () {
        this._enabled = true;
        // Detection needs the camera, so turn it on when it is off.
        const video = this._videoElement() ? Promise.resolve() : this._enableVideo(!this._isMirrored());
        return Promise.all([video, this._loadTask()]).then(() => {
            this._scheduleLoop();
        });
    }

    stopDetection () {
        this._enabled = false;
        this._clearDetections();
    }

    _clearDetections () {
        this._detections = [];
        this._drawOverlay();
    }

    /**
     * Run the detection loop on the next animation frame while the detector
     * is enabled.
     */
    _scheduleLoop () {
        if (this._loopScheduled) return;
        if (!this._enabled) return;
        if (typeof requestAnimationFrame !== 'function') return;
        this._loopScheduled = true;
        requestAnimationFrame(() => {
            this._loopScheduled = false;
            this._detectFrame();
            this._scheduleLoop();
        });
    }

    /**
     * Run the detector on the current video frame.
     */
    _detectFrame () {
        const video = this._videoElement();
        if (!video || video.readyState < 2 || !video.videoWidth) {
            // The camera was turned off: do not keep reporting stale results.
            if (!video && this._detections.length > 0) this._clearDetections();
            return;
        }
        // Skip when the camera has not produced a new frame yet.
        if (video.currentTime === this._lastVideoTime) return;
        this._lastVideoTime = video.currentTime;
        if (!this._enabled || !this._task) return;
        // MediaPipe requires strictly increasing timestamps.
        const timestamp = Math.max(performance.now(), this._lastTimestamp + 1);
        this._lastTimestamp = timestamp;
        try {
            this._setResult(this._task.recognizeForVideo(video, timestamp));
        } catch (error) {
            // eslint-disable-next-line no-console
            console.warn('AI Camera Hand: detection failed', error);
        }
        this._drawOverlay();
    }

    /**
     * Store a MediaPipe result as a list of hands ordered from the left of
     * the stage to the right.
     * @param {object} result - result object of the gesture recognizer.
     */
    _setResult (result) {
        const lists = (result && result.landmarks) || [];
        const detections = lists.map((landmarks, i) => {
            const categories = result.gestures && result.gestures[i];
            const best = categories && categories[0];
            return {landmarks, gesture: (best && best.categoryName) || ''};
        });
        const mirror = this._isMirrored();
        const orderX = detection => {
            const landmark = detection.landmarks[ORDER_LANDMARK];
            return landmark ? toStageX(landmark.x, mirror) : 0;
        };
        detections.sort((a, b) => orderX(a) - orderX(b));
        this._detections = detections;
    }

    /**
     * @returns {?object} - the first (leftmost on the stage) detected hand,
     *   or null when there is none.
     */
    _detection () {
        return this._detections[0] || null;
    }

    /**
     * @returns {boolean} - whether a hand is detected now.
     */
    isFound () {
        return this._detections.length > 0;
    }

    /**
     * Stage coordinate of a landmark.
     * @param {?object} detection - a detection or null.
     * @param {*} part - landmark index from a block argument.
     * @param {*} axis - 'x' or 'y'.
     * @returns {number|string} - the coordinate, or '' when it is not detected.
     */
    _coordinate (detection, part, axis) {
        if (!detection) return '';
        const landmark = detection.landmarks[Math.floor(Cast.toNumber(part))];
        if (!landmark) return '';
        if (Cast.toString(axis) === 'y') return round1(toStageY(landmark.y));
        return round1(toStageX(landmark.x, this._isMirrored()));
    }

    handPosition (args) {
        return this._coordinate(this._detection(), args.PART, args.AXIS);
    }

    /**
     * Hat block. The runtime starts its script when the answer turns from
     * false to true (hats of extensions are edge-activated by default).
     * @param {object} args - the block arguments.
     * @returns {boolean} - whether the hand makes the chosen shape now.
     */
    whenGesture (args) {
        return this.isGesture(args);
    }

    /**
     * @param {object} args - the block arguments.
     * @returns {boolean} - whether the hand makes the chosen shape now.
     */
    isGesture (args) {
        const hand = this._detection();
        if (!hand) return false;
        const gesture = GESTURES.find(item => item.value === Cast.toString(args.GESTURE));
        return Boolean(gesture) && hand.gesture === gesture.category;
    }

    // ---- Landmark overlay ----

    setLandmarksVisible (args) {
        this._landmarksVisible = Cast.toString(args.MODE) !== 'hide';
        this._drawOverlay();
    }

    /**
     * Create the renderer skin and drawable for the overlay if needed.
     * @returns {boolean} - whether the overlay is available.
     */
    _ensureOverlay () {
        if (this._overlaySkinId !== null) return true;
        const renderer = this.runtime && this.runtime.renderer;
        if (!renderer || typeof document === 'undefined') return false;
        const canvas = document.createElement('canvas');
        canvas.width = STAGE_WIDTH * OVERLAY_SCALE;
        canvas.height = STAGE_HEIGHT * OVERLAY_SCALE;
        this._overlayCanvas = canvas;
        this._overlayCtx = canvas.getContext('2d');
        this._overlaySkinId = renderer.createBitmapSkin(canvas, OVERLAY_SCALE);
        // The 'pen' layer group is above the video and behind every sprite.
        this._overlayDrawableId = renderer.createDrawable('pen');
        renderer.updateDrawableSkinId(this._overlayDrawableId, this._overlaySkinId);
        return true;
    }

    /**
     * Redraw the overlay from the latest detections (or clear it when hidden).
     */
    _drawOverlay () {
        // Nothing to draw or to clear before the overlay is needed.
        if (this._overlaySkinId === null &&
            (!this._landmarksVisible || this._detections.length === 0)) return;
        if (!this._ensureOverlay()) return;
        const ctx = this._overlayCtx;
        const mirror = this._isMirrored();
        ctx.clearRect(0, 0, this._overlayCanvas.width, this._overlayCanvas.height);
        if (this._landmarksVisible) {
            const point = landmark => ({
                x: (toStageX(landmark.x, mirror) + (STAGE_WIDTH / 2)) * OVERLAY_SCALE,
                y: ((STAGE_HEIGHT / 2) - toStageY(landmark.y)) * OVERLAY_SCALE
            });
            this._detections.forEach(hand => {
                this._drawLines(ctx, hand.landmarks, GestureRecognizer.HAND_CONNECTIONS,
                    OVERLAY_COLOR, 4, point);
                this._drawDots(ctx, hand.landmarks, OVERLAY_COLOR, 5, point);
            });
        }
        this.runtime.renderer.updateBitmapSkin(this._overlaySkinId, this._overlayCanvas, OVERLAY_SCALE);
        this.runtime.requestRedraw();
    }

    _drawLines (ctx, landmarks, connections, color, width, point) {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.lineCap = 'round';
        ctx.beginPath();
        (connections || []).forEach(connection => {
            const start = landmarks[connection.start];
            const end = landmarks[connection.end];
            if (!start || !end) return;
            const from = point(start);
            const to = point(end);
            ctx.moveTo(from.x, from.y);
            ctx.lineTo(to.x, to.y);
        });
        ctx.stroke();
    }

    _drawDots (ctx, landmarks, color, radius, point) {
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        landmarks.forEach(landmark => {
            const p = point(landmark);
            ctx.beginPath();
            ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
        });
    }
}

export {ExtensionBlocks as default, ExtensionBlocks as blockClass};
