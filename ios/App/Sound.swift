// Sound that keeps going with the iPhone locked: brown noise and rain made on the phone (no files),
// with a fade-out timer, and your own playlist from the Music app for study.
// DayPulse asks: "noise" { k: brown|rain|gotham|off, vol, mins }, "music" { op: list|play|pause, id, sh }
// and "sfx" { k: tick|done|bat100|gong } (short UI sounds that mix with whatever else is playing).
import AVFoundation
import MediaPlayer

enum Sound {
    private final class Gen { var last: Float = 0, last2: Float = 0, low: Float = 0, drop: Float = 0, dropLen: Float = 1, ph: Double = 0, lfo: Double = 0 }
    private static var engine: AVAudioEngine?
    private static var timer: Timer?
    private static var target: Float = 0.5
    private static var endAt: Date?
    private static var watching = false
    private(set) static var kind = ""
    /// Tells the page when the sound stops by itself (the fade-out, a call).
    static var onStop: (() -> Void)?

    static func noise(_ k: String, vol: Float, mins: Double) {
        if k != "brown" && k != "rain" && k != "gotham" { stop(); return }
        if kind == k, let e = engine, e.isRunning { // the same sound: new volume or timer only
            target = max(0, min(1, vol))
            if mins >= 0 { endAt = mins > 0 ? Date().addingTimeInterval(mins * 60) : nil } // -1: keep the timer
            return
        }
        stop(quiet: true)
        let s = AVAudioSession.sharedInstance()
        try? s.setCategory(.playback, mode: .default, options: [])
        try? s.setActive(true)
        let e = AVAudioEngine()
        let sr = e.outputNode.outputFormat(forBus: 0).sampleRate
        guard sr > 0, let fmt = AVAudioFormat(standardFormatWithSampleRate: sr, channels: 2) else { return }
        let g = Gen(), rain = k == "rain", gotham = k == "gotham", step = 1.0 / sr
        let src = AVAudioSourceNode(format: fmt) { _, _, frames, abl -> OSStatus in
            let bufs = UnsafeMutableAudioBufferListPointer(abl)
            for f in 0..<Int(frames) {
                let w = Float.random(in: -1...1)
                g.last = (g.last + 0.02 * w) / 1.02 // brown: integrated white noise
                var v = g.last * 3.5
                if rain {
                    // A soft bed of high hiss plus a few quick-fading drops over a low rumble.
                    g.last2 = 0.6 * g.last2 + 0.4 * w
                    if g.drop < 0.001, Float.random(in: 0...1) < 0.00004 { g.drop = Float.random(in: 0.15...0.6); g.dropLen = Float.random(in: 200...1100) }
                    let d = g.drop * Float.random(in: -1...1); g.drop *= exp(-5 / g.dropLen)
                    v = v * 0.35 + (w - g.last2) * 0.22 + d
                }
                if gotham {
                    // Gotham night: a warm drone under a very low-passed rumble, with rain far off.
                    g.low += 0.012 * (g.last - g.low)
                    g.lfo += step * 0.07; g.ph += step * 55
                    if g.ph > 1 { g.ph -= 1 }; if g.lfo > 1 { g.lfo -= 1 }
                    let swell = Float(0.8 + 0.2 * sin(2 * .pi * g.lfo))
                    let drone = Float(sin(2 * .pi * g.ph) + 0.35 * sin(4 * .pi * g.ph)) * 0.045 * swell
                    g.last2 = 0.7 * g.last2 + 0.3 * w
                    if g.drop < 0.001, Float.random(in: 0...1) < 0.00002 { g.drop = Float.random(in: 0.05...0.18); g.dropLen = Float.random(in: 400...1600) }
                    let d = g.drop * Float.random(in: -1...1); g.drop *= exp(-5 / g.dropLen)
                    v = g.low * 7 * swell + drone + (w - g.last2) * 0.06 + d
                }
                for b in bufs { b.mData?.assumingMemoryBound(to: Float.self)[f] = v }
            }
            return noErr
        }
        e.attach(src)
        e.connect(src, to: e.mainMixerNode, format: fmt)
        target = max(0, min(1, vol))
        e.mainMixerNode.outputVolume = 0
        do { try e.start() } catch { return }
        engine = e; kind = k
        endAt = mins > 0 ? Date().addingTimeInterval(mins * 60) : nil
        nowPlaying()
        watch()
        // Fade in over 2 s; fade out over the last minute of the timer, then stop.
        timer = Timer.scheduledTimer(withTimeInterval: 0.25, repeats: true) { _ in
            guard let e = engine else { return }
            var want = target
            if let end = endAt {
                let left = end.timeIntervalSinceNow
                if left <= 0 { stop(); return }
                if left < 60 { want = target * Float(left / 60) }
            }
            let v = e.mainMixerNode.outputVolume
            e.mainMixerNode.outputVolume = v + (want - v) * 0.12
        }
    }

    static func stop(quiet: Bool = false) {
        timer?.invalidate(); timer = nil
        engine?.stop(); engine = nil
        let was = kind; kind = ""; endAt = nil
        if !was.isEmpty {
            MPNowPlayingInfoCenter.default().nowPlayingInfo = nil
            try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
            if !quiet { onStop?() }
        }
    }

    // MARK: UI sounds
    /// Short sounds made on the phone (no files): a tick, a done chime, the full-day chord and a
    /// timer-finish bell. They play on the ambient path, mixed in: Apple Music or Spotify never stop
    /// for them, and the ring/silent switch silences them like any UI sound.
    private static var players: [AVAudioPlayer] = []
    private static var cache: [String: Data] = [:]
    static func sfx(_ k: String) {
        guard let data = cache[k] ?? wav(k) else { return }
        cache[k] = data
        let s = AVAudioSession.sharedInstance()
        if kind.isEmpty { // the noise isn't playing: don't touch its session while it is
            try? s.setCategory(.ambient, mode: .default, options: [.mixWithOthers])
            try? s.setActive(true)
        }
        guard let p = try? AVAudioPlayer(data: data) else { return }
        p.volume = 0.8
        players.removeAll { !$0.isPlaying }
        players.append(p)
        p.play()
    }
    /// Partials: (start s, frequency Hz, amplitude, decay per second).
    private static func wav(_ k: String) -> Data? {
        let sr = 44100.0
        var parts: [(Double, Double, Double, Double)] = []
        var len = 0.3, click = false
        switch k {
        case "tick": len = 0.012; click = true; parts = [(0, 3200, 0.22, 420), (0, 1600, 0.12, 380)]
        case "done": len = 0.42; parts = [(0, 659.3, 0.20, 9), (0, 1318.5, 0.05, 14), (0.09, 880, 0.22, 7), (0.09, 1760, 0.05, 12)]
        case "bat100": len = 1.5; parts = [(0, 196, 0.16, 2.6), (0, 392, 0.05, 3.5), (0.06, 246.9, 0.14, 2.6), (0.06, 493.9, 0.04, 3.5), (0.12, 293.7, 0.14, 2.4), (0.12, 587.3, 0.04, 3.2)]
        case "gong": len = 2.2; parts = [(0, 220, 0.18, 1.8), (0, 607.2, 0.07, 3.2), (0, 1188, 0.03, 5), (0, 440, 0.05, 2.6)]
        default: return nil
        }
        let n = Int(sr * len)
        var pcm = [Int16](repeating: 0, count: n)
        for i in 0..<n {
            let t = Double(i) / sr
            var v = 0.0
            for (a, f, amp, dec) in parts where t >= a {
                let u = t - a
                let att = min(1, u / 0.004) // 4 ms attack: no click at the start
                v += amp * att * exp(-dec * u) * sin(2 * .pi * f * u)
            }
            if click { v += Double.random(in: -1...1) * 0.08 * exp(-600 * t) }
            let tail = min(1, (len - t) / 0.01) // 10 ms release
            pcm[i] = Int16(max(-1, min(1, v * tail)) * 32000)
        }
        var d = Data()
        func u32(_ x: UInt32) { var y = x.littleEndian; d.append(Data(bytes: &y, count: 4)) }
        func u16(_ x: UInt16) { var y = x.littleEndian; d.append(Data(bytes: &y, count: 2)) }
        d.append("RIFF".data(using: .ascii)!); u32(UInt32(36 + n * 2)); d.append("WAVE".data(using: .ascii)!)
        d.append("fmt ".data(using: .ascii)!); u32(16); u16(1); u16(1); u32(UInt32(sr)); u32(UInt32(sr) * 2); u16(2); u16(16)
        d.append("data".data(using: .ascii)!); u32(UInt32(n * 2))
        pcm.withUnsafeBufferPointer { d.append(Data(buffer: $0)) }
        return d
    }

    /// The Lock Screen shows it, with pause; a call or an alarm pauses it, and it comes back after.
    private static func nowPlaying() {
        MPNowPlayingInfoCenter.default().nowPlayingInfo = [
            MPMediaItemPropertyTitle: kind == "rain" ? "Rain" : kind == "gotham" ? "Gotham night" : "Brown noise",
            MPMediaItemPropertyArtist: "DayPulse",
            MPNowPlayingInfoPropertyPlaybackRate: 1.0,
        ]
    }
    private static func watch() {
        guard !watching else { return }
        watching = true
        let rc = MPRemoteCommandCenter.shared()
        rc.pauseCommand.isEnabled = true
        rc.togglePlayPauseCommand.isEnabled = true
        rc.pauseCommand.addTarget { _ in
            guard !kind.isEmpty else { return .noActionableNowPlayingItem }
            stop(); return .success
        }
        rc.togglePlayPauseCommand.addTarget { _ in
            guard !kind.isEmpty else { return .noActionableNowPlayingItem }
            stop(); return .success
        }
        NotificationCenter.default.addObserver(forName: AVAudioSession.interruptionNotification, object: nil, queue: .main) { n in
            guard let raw = n.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt, let t = AVAudioSession.InterruptionType(rawValue: raw) else { return }
            if t == .ended, let e = engine, !e.isRunning {
                try? AVAudioSession.sharedInstance().setActive(true)
                do { try e.start() } catch { restart() }
            }
        }
        // AirPods connecting or dropping out, a speaker, a new sample rate: the engine stops itself.
        // Build it again on the new output, with the same sound, volume and time left.
        NotificationCenter.default.addObserver(forName: .AVAudioEngineConfigurationChange, object: nil, queue: .main) { n in
            guard let e = engine, (n.object as? AVAudioEngine) === e else { return }
            restart()
        }
        NotificationCenter.default.addObserver(forName: AVAudioSession.mediaServicesWereResetNotification, object: nil, queue: .main) { _ in
            if engine != nil { restart() }
        }
    }

    private static func restart() {
        let k = kind, v = target, left = endAt?.timeIntervalSinceNow
        guard !k.isEmpty else { return }
        if let l = left, l <= 0 { stop(); return }
        stop(quiet: true)
        noise(k, vol: v, mins: left.map { max(0.1, $0 / 60) } ?? 0)
        if engine == nil { onStop?() } // couldn't start again: the page shows it as off
    }
}

/// Your playlists in the Music app (Apple Music or your own library), for Study.
enum Music {
    static func allowed() async -> Bool {
        switch MPMediaLibrary.authorizationStatus() {
        case .authorized: return true
        case .notDetermined:
            return await withCheckedContinuation { (k: CheckedContinuation<Bool, Never>) in
                MPMediaLibrary.requestAuthorization { k.resume(returning: $0 == .authorized) }
            }
        default: return false
        }
    }
    static func playlists() -> [[String: Any]] {
        let L = (MPMediaQuery.playlists().collections ?? []).compactMap { $0 as? MPMediaPlaylist }
        return L.prefix(100).map { p -> [String: Any] in ["id": String(p.persistentID), "n": p.name ?? "Playlist", "c": p.count] }
    }
    private static var started: (id: String, at: Date)?
    static func play(_ id: String, shuffle: Bool) -> Bool {
        guard let pid = UInt64(id) else { return false }
        // Already started for this Study (from a widget, then again when the page caught up): leave it.
        let p0 = MPMusicPlayerController.systemMusicPlayer
        if let s = started, s.id == id, s.at.timeIntervalSinceNow > -900, p0.playbackState == .playing { return true }
        started = (id, Date())
        let q = MPMediaQuery.playlists()
        q.addFilterPredicate(MPMediaPropertyPredicate(value: NSNumber(value: pid), forProperty: MPMediaPlaylistPropertyPersistentID))
        guard let c = q.collections, !c.isEmpty else { return false }
        let p = MPMusicPlayerController.systemMusicPlayer
        p.setQueue(with: q)
        p.shuffleMode = shuffle ? .songs : .off
        p.play()
        return true
    }
    static func pause() {
        let p = MPMusicPlayerController.systemMusicPlayer
        if p.playbackState == .playing { p.pause() }
    }
}

/// Taps from widgets, Siri, the Watch or the Action button: sound follows the timers at once, even
/// before DayPulse's page has woken up to take the tap in.
enum SoundFollow {
    static func install() {
        TapHooks.after = { app, kind, before in
            guard app == "dp" else { return }
            DispatchQueue.main.async { tap(kind, before: before) }
        }
    }
    /// The timer running as far as sound knows: from DayPulse's last picture, then each tap since
    /// (a widget's picture of a just-started timer doesn't say which one it is).
    static var cur: String?
    static func tap(_ k: String, before b0: String?) {
        let mu = Store.snap("dp")["mu"], before = b0 ?? cur
        let switches = k.hasPrefix("toggle:") || k.hasPrefix("start:") || k == "stop" || k.hasPrefix("stop:") || k == "task_stop" || k == "task_done" || k == "task" || k == "routine_start" || k == "gym_plan"
        let startsStudy = (k == "toggle:study" && before != "study") || k == "start:study"
        let stopsStudy = before == "study" && switches && !startsStudy
        let startsSleep = (k == "toggle:sleep" && before != "sleep") || k == "start:sleep" || k == "shutdown"
        let endsSleep = k == "im_up" || (before == "sleep" && switches && !startsSleep)
        if mu["on"].bool, let pl = mu["pl"].str, !pl.isEmpty {
            if startsStudy { _ = Music.play(pl, shuffle: mu["sh"].bool) } else if stopsStudy { Music.pause() }
        }
        cur = startsStudy ? "study" : startsSleep ? "sleep" : (switches || endsSleep) ? nil : cur
        if let nz = mu["nz"].str, !nz.isEmpty {
            if startsSleep { Sound.noise(nz, vol: Float(mu["vol"].num ?? 0.5), mins: mu["fade"].num ?? 0) }
            else if endsSleep && !Sound.kind.isEmpty { Sound.stop() }
        }
    }
}
