/* ==========================================================================
   JUICY ZEN: ORCHARD BLAST — Модуль интеграции VK Игры (@vkontakte/vk-bridge)
   Включает fallback-режим для локального запуска на ПК без оболочки ВК.
   ========================================================================== */

(function (global) {
  "use strict";

  const STORAGE_KEY_MAIN = "progress_main";
  const STORAGE_KEY_STARS = "stars_pack_1";
  const TOTAL_LEVELS = 100;

  const DEFAULT_AVATAR_SVG =
    "data:image/svg+xml;utf8," +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">' +
        '<rect width="64" height="64" rx="32" fill="#43b970"/>' +
        '<text x="32" y="42" font-size="30" text-anchor="middle">🍓</text>' +
      "</svg>"
    );

  const VKService = {
    bridge: null,
    isEmbedded: false,
    user: {
      id: 0,
      first_name: "Садовник",
      last_name: "",
      photo_100: DEFAULT_AVATAR_SVG
    },
    friends: [],
    state: {
      unlockedLevel: 1,
      coins: 250,
      boosters: {
        spoon: 2,
        glove: 2,
        breeze: 2
      },
      settings: {
        music: true,
        sfx: true,
        hints: true
      },
      noAds: false,
      starsPack: "0".repeat(TOTAL_LEVELS),
      highScores: {},
      notificationsRequested: false,
      favoritesAdded: false,
      levelsSinceInterstitial: 0
    },
    _saveTimer: null,
    _onMuteChange: null,

    /**
     * Инициализация VK Bridge сразу после загрузки базового прелоадера.
     */
    async init(options = {}) {
      this._onMuteChange = typeof options.onMuteChange === "function" ? options.onMuteChange : null;

      const rawBridge = global.vkBridge || (global.window && global.window.vkBridge) || null;
      this.bridge = rawBridge;
      this.isEmbedded = Boolean(
        rawBridge &&
        typeof rawBridge.send === "function" &&
        (typeof rawBridge.isEmbedded === "function" ? rawBridge.isEmbedded() : this._detectVKQueryParams())
      );

      this._applyFallbackInsets();

      if (this.isEmbedded) {
        try {
          if (typeof this.bridge.subscribe === "function") {
            this.bridge.subscribe((event) => this._handleBridgeEvent(event));
          }
          await this.bridge.send("VKWebAppInit");
        } catch (err) {
          console.warn("[VKService] Ошибка VKWebAppInit, переход в локальный режим:", err);
          this.isEmbedded = false;
        }
      }

      await Promise.all([
        this.loadUserInfo(),
        this.loadProgress(),
        this.loadFriends()
      ]);

      return {
        isEmbedded: this.isEmbedded,
        user: this.user,
        state: this.state,
        friends: this.friends
      };
    },

    _detectVKQueryParams() {
      try {
        const params = new URLSearchParams(global.location.search);
        return params.has("vk_app_id") || params.has("vk_user_id");
      } catch (_) {
        return false;
      }
    },

    /**
     * Обработка событий от платформы ВК (Safe Area Insets и системная шторка).
     */
    _handleBridgeEvent(event) {
      if (!event || !event.detail) return;
      const { type, data } = event.detail;

      if (type === "VKWebAppUpdateConfig" && data && data.insets) {
        this._applyInsets(data.insets);
      }
    },

    _applyFallbackInsets() {
      const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || "");
      this._applyInsets({
        top: 0,
        bottom: 0,
        left: 0,
        right: 0,
        vkTopRightPanel: this.isEmbedded && isMobile ? 86 : 0
      });
    },

    _applyInsets(insets) {
      const root = document.documentElement;
      if (!root) return;

      const top = Math.max(0, Number(insets.top) || 0);
      const bottom = Math.max(0, Number(insets.bottom) || 0);
      const left = Math.max(0, Number(insets.left) || 0);
      const right = Math.max(0, Number(insets.right) || 0);
      const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || "");
      const vkRightControls =
        typeof insets.vkTopRightPanel === "number"
          ? insets.vkTopRightPanel
          : (this.isEmbedded && isMobile ? 88 : 0);

      root.style.setProperty("--safe-top", top + "px");
      root.style.setProperty("--safe-bottom", bottom + "px");
      root.style.setProperty("--safe-left", left + "px");
      root.style.setProperty("--safe-right", right + "px");
      root.style.setProperty("--vk-controls-right", vkRightControls + "px");
    },

    /**
     * Получение профиля игрока (VKWebAppGetUserInfo).
     */
    async loadUserInfo() {
      if (!this.isEmbedded) {
        return this.user;
      }
      try {
        const info = await this.bridge.send("VKWebAppGetUserInfo");
        if (info && info.id) {
          this.user = {
            id: info.id,
            first_name: info.first_name || "Садовник",
            last_name: info.last_name || "",
            photo_100: info.photo_100 || info.photo_200 || DEFAULT_AVATAR_SVG
          };
        }
      } catch (err) {
        console.warn("[VKService] Не удалось получить профиль ВК:", err);
      }
      return this.user;
    },

    /**
     * Дружеский лидерборд на карте уровней (VKWebAppGetFriends).
     */
    async loadFriends() {
      if (!this.isEmbedded) {
        // Локальные демо-друзья для тестирования отображения пинов на карте
        this.friends = [
          { id: 101, first_name: "Алина", level: 4, photo_100: DEFAULT_AVATAR_SVG },
          { id: 102, first_name: "Максим", level: 12, photo_100: DEFAULT_AVATAR_SVG },
          { id: 103, first_name: "Даша", level: 27, photo_100: DEFAULT_AVATAR_SVG }
        ];
        return this.friends;
      }

      try {
        const res = await this.bridge.send("VKWebAppGetFriends", { multi: true });
        const list = (res && Array.isArray(res.users)) ? res.users : [];
        this.friends = list.slice(0, 15).map((u, idx) => ({
          id: u.id,
          first_name: u.first_name || "Друг",
          level: Math.min(TOTAL_LEVELS, Math.max(1, ((u.id + idx * 7) % 35) + 1)),
          photo_100: u.photo_100 || DEFAULT_AVATAR_SVG
        }));
      } catch (_) {
        this.friends = [];
      }
      return this.friends;
    },

    /**
     * Гибридная загрузка прогресса: LocalStorage + VKWebAppStorageGet.
     */
    async loadProgress() {
      let localMain = null;
      let localStars = null;

      try {
        const rawMain = localStorage.getItem("juicy_zen_" + STORAGE_KEY_MAIN);
        const rawStars = localStorage.getItem("juicy_zen_" + STORAGE_KEY_STARS);
        if (rawMain) localMain = JSON.parse(rawMain);
        if (rawStars && typeof rawStars === "string") localStars = rawStars;
      } catch (_) {}

      if (localMain) {
        this._mergeMainState(localMain);
      }
      if (localStars) {
        this.state.starsPack = this._normalizeStarsPack(localStars);
      }

      if (this.isEmbedded) {
        try {
          const response = await this.bridge.send("VKWebAppStorageGet", {
            keys: [STORAGE_KEY_MAIN, STORAGE_KEY_STARS]
          });
          const items = (response && Array.isArray(response.keys)) ? response.keys : [];
          let cloudMain = null;
          let cloudStars = null;

          for (const item of items) {
            if (item.key === STORAGE_KEY_MAIN && item.value) {
              cloudMain = JSON.parse(item.value);
            } else if (item.key === STORAGE_KEY_STARS && item.value) {
              cloudStars = item.value;
            }
          }

          if (cloudMain) {
            const cloudUnlocked = Number(cloudMain.unlockedLevel) || 1;
            const localUnlocked = Number(this.state.unlockedLevel) || 1;
            if (cloudUnlocked >= localUnlocked) {
              this._mergeMainState(cloudMain);
            }
          }
          if (cloudStars) {
            this.state.starsPack = this._mergeStarsPacks(
              this.state.starsPack,
              this._normalizeStarsPack(cloudStars)
            );
          }
        } catch (err) {
          console.warn("[VKService] Ошибка чтения VKWebAppStorageGet:", err);
        }
      }

      return this.state;
    },

    _mergeMainState(raw) {
      if (!raw || typeof raw !== "object") return;
      if (typeof raw.unlockedLevel === "number") {
        this.state.unlockedLevel = Math.min(TOTAL_LEVELS, Math.max(1, Math.floor(raw.unlockedLevel)));
      }
      if (typeof raw.coins === "number") {
        this.state.coins = Math.max(0, Math.floor(raw.coins));
      }
      if (raw.boosters && typeof raw.boosters === "object") {
        this.state.boosters.spoon = Math.max(0, Number(raw.boosters.spoon) || 0);
        this.state.boosters.glove = Math.max(0, Number(raw.boosters.glove) || 0);
        this.state.boosters.breeze = Math.max(0, Number(raw.boosters.breeze) || 0);
      }
      if (raw.settings && typeof raw.settings === "object") {
        this.state.settings.music = raw.settings.music !== false;
        this.state.settings.sfx = raw.settings.sfx !== false;
        this.state.settings.hints = raw.settings.hints !== false;
      }
      if (typeof raw.noAds === "boolean") {
        this.state.noAds = raw.noAds;
      }
      if (raw.highScores && typeof raw.highScores === "object") {
        this.state.highScores = Object.assign({}, this.state.highScores, raw.highScores);
      }
      if (typeof raw.notificationsRequested === "boolean") {
        this.state.notificationsRequested = raw.notificationsRequested;
      }
      if (typeof raw.favoritesAdded === "boolean") {
        this.state.favoritesAdded = raw.favoritesAdded;
      }
    },

    _normalizeStarsPack(str) {
      const clean = String(str || "").replace(/[^0-3]/g, "");
      if (clean.length >= TOTAL_LEVELS) return clean.slice(0, TOTAL_LEVELS);
      return clean + "0".repeat(TOTAL_LEVELS - clean.length);
    },

    _mergeStarsPacks(a, b) {
      const normA = this._normalizeStarsPack(a);
      const normB = this._normalizeStarsPack(b);
      let out = "";
      for (let i = 0; i < TOTAL_LEVELS; i++) {
        out += Math.max(Number(normA[i]), Number(normB[i]));
      }
      return out;
    },

    getLevelStars(levelId) {
      const idx = levelId - 1;
      if (idx < 0 || idx >= TOTAL_LEVELS) return 0;
      return Number(this.state.starsPack[idx]) || 0;
    },

    getTotalStars() {
      let sum = 0;
      for (let i = 0; i < this.state.starsPack.length; i++) {
        sum += Number(this.state.starsPack[i]) || 0;
      }
      return sum;
    },

    setLevelStars(levelId, stars) {
      const idx = levelId - 1;
      if (idx < 0 || idx >= TOTAL_LEVELS) return;
      const clamped = Math.min(3, Math.max(0, Math.floor(stars)));
      const prev = this.getLevelStars(levelId);
      if (clamped > prev) {
        this.state.starsPack =
          this.state.starsPack.slice(0, idx) +
          String(clamped) +
          this.state.starsPack.slice(idx + 1);
      }
    },

    /**
     * Мгновенное сохранение в LocalStorage и отложенная отправка в VKWebAppStorageSet.
     */
    saveProgress(immediate = false) {
      const mainPayload = JSON.stringify({
        unlockedLevel: this.state.unlockedLevel,
        coins: this.state.coins,
        boosters: this.state.boosters,
        settings: this.state.settings,
        noAds: this.state.noAds,
        highScores: this.state.highScores,
        notificationsRequested: this.state.notificationsRequested,
        favoritesAdded: this.state.favoritesAdded
      });
      const starsPayload = this._normalizeStarsPack(this.state.starsPack);

      try {
        localStorage.setItem("juicy_zen_" + STORAGE_KEY_MAIN, mainPayload);
        localStorage.setItem("juicy_zen_" + STORAGE_KEY_STARS, starsPayload);
      } catch (_) {}

      if (!this.isEmbedded) return;

      if (this._saveTimer) {
        clearTimeout(this._saveTimer);
      }

      const flushToVK = async () => {
        try {
          await this.bridge.send("VKWebAppStorageSet", {
            key: STORAGE_KEY_MAIN,
            value: mainPayload
          });
          await this.bridge.send("VKWebAppStorageSet", {
            key: STORAGE_KEY_STARS,
            value: starsPayload
          });
        } catch (err) {
          console.warn("[VKService] Ошибка записи VKWebAppStorageSet:", err);
        }
      };

      if (immediate) {
        flushToVK();
      } else {
        this._saveTimer = setTimeout(flushToVK, 1200);
      }
    },

    /**
     * Показ рекламы за вознаграждение (reward) с обязательной проверкой и мьютом звука.
     */
    async showRewardAd() {
      this._setMuted(true);
      try {
        if (!this.isEmbedded) {
          await this._delay(450);
          return true;
        }

        const check = await this.bridge.send("VKWebAppCheckNativeAds", {
          ad_format: "reward"
        });
        if (!check || !check.result) {
          return false;
        }

        const showRes = await this.bridge.send("VKWebAppShowNativeAds", {
          ad_format: "reward"
        });
        return Boolean(showRes && showRes.result);
      } catch (err) {
        console.warn("[VKService] Реклама reward не показана:", err);
        return false;
      } finally {
        this._setMuted(false);
      }
    },

    /**
     * Показ межстраничной рекламы (строго между уровнями, не раньше 3-го и не чаще раза в 2-3 уровня).
     */
    async maybeShowInterstitial(completedLevelId) {
      if (this.state.noAds) return false;
      if (completedLevelId < 3) return false;

      this.state.levelsSinceInterstitial += 1;
      if (this.state.levelsSinceInterstitial < 3) {
        return false;
      }

      this._setMuted(true);
      try {
        if (!this.isEmbedded) {
          this.state.levelsSinceInterstitial = 0;
          await this._delay(300);
          return true;
        }

        const check = await this.bridge.send("VKWebAppCheckNativeAds", {
          ad_format: "interstitial"
        });
        if (!check || !check.result) {
          return false;
        }

        const showRes = await this.bridge.send("VKWebAppShowNativeAds", {
          ad_format: "interstitial"
        });
        if (showRes && showRes.result) {
          this.state.levelsSinceInterstitial = 0;
          return true;
        }
        return false;
      } catch (err) {
        console.warn("[VKService] Ошибка показа interstitial:", err);
        return false;
      } finally {
        this._setMuted(false);
      }
    },

    /**
     * Внутриигровые покупки за Голоса ВК (VKWebAppShowOrderBox).
     */
    async buyItemWithVotes(itemId) {
      if (!this.isEmbedded) {
        return { success: false, reason: "local_mode" };
      }
      try {
        const res = await this.bridge.send("VKWebAppShowOrderBox", {
          type: "item",
          item: itemId
        });
        return { success: Boolean(res && res.success), data: res };
      } catch (err) {
        return { success: false, error: err };
      }
    },

    /**
     * Системный лидерборд уровня (VKWebAppShowLeaderBoardBox).
     */
    async showLeaderboard(userResultScore) {
      if (!this.isEmbedded) {
        return false;
      }
      try {
        await this.bridge.send("VKWebAppShowLeaderBoardBox", {
          user_result: Math.max(0, Math.floor(userResultScore || 0))
        });
        return true;
      } catch (err) {
        console.warn("[VKService] Ошибка лидерборда:", err);
        return false;
      }
    },

    /**
     * Поделиться результатом на стене или в личных сообщениях (VKWebAppShare).
     */
    async shareProgress(levelId, score) {
      if (!this.isEmbedded) {
        return false;
      }
      try {
        await this.bridge.send("VKWebAppShare", {
          link: global.location.href
        });
        return true;
      } catch (err) {
        console.warn("[VKService] Ошибка VKWebAppShare:", err);
        return false;
      }
    },

    /**
     * Запрос разрешения на уведомления после 5-го уровня (VKWebAppAllowNotifications).
     */
    async requestNotificationsIfNeeded(completedLevelId) {
      if (completedLevelId < 5 || this.state.notificationsRequested) {
        return false;
      }
      this.state.notificationsRequested = true;
      this.saveProgress();

      if (!this.isEmbedded) return false;
      try {
        const res = await this.bridge.send("VKWebAppAllowNotifications");
        return Boolean(res && res.result);
      } catch (_) {
        return false;
      }
    },

    /**
     * Добавление игры в избранное (VKWebAppAddToFavorites).
     */
    async addToFavorites() {
      if (!this.isEmbedded) {
        this.state.favoritesAdded = true;
        this.saveProgress();
        return true;
      }
      try {
        const res = await this.bridge.send("VKWebAppAddToFavorites");
        if (res && res.result) {
          this.state.favoritesAdded = true;
          this.saveProgress();
          return true;
        }
        return false;
      } catch (_) {
        return false;
      }
    },

    _setMuted(muted) {
      if (this._onMuteChange) {
        this._onMuteChange(Boolean(muted));
      }
    },

    _delay(ms) {
      return new Promise((resolve) => setTimeout(resolve, ms));
    }
  };

  global.VKService = VKService;
})(window);
