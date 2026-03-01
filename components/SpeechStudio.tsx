import React, { useState, useRef, useEffect, useCallback } from 'react';
import { VoiceName } from '../types';
import { generateSpeech } from '../services/geminiService';
import { decodeBase64, decodeAudioData, createWavBlob } from '../utils/audio';
import { AudioVisualizer } from './AudioVisualizer';
import { Loader2, Play, Square, Volume2, Wand2, Download, Mic2 } from 'lucide-react';

const DEFAULT_SCRIPT = `“Girls, why has nobody ever told me I was literally frying my hair every time I used these straighteners?!”

“I have super sensitive hair and I barely straighten it, but my strands were still getting completely destroyed…”

“Until my sister gave me this little beauty…”  

“It heats up in 30 seconds, has 3 temperature settings, fits right in my bag and it’s totally wireless!”

“This thing saved my life. I straighten my hair in the taxi on the way to work or going to happy hour — literally anywhere.”

“My sister bought it from the site I put in my bio. I’ve already found so many viral products there.”`;

export const SpeechStudio: React.FC = () => {
  const [text, setText] = useState<string>(DEFAULT_SCRIPT);
  const [voice, setVoice] = useState<VoiceName>(VoiceName.Kore);
  const [instruction, setInstruction] = useState<string>("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [hasAudio, setHasAudio] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Audio Context Refs
  const audioContextRef = useRef<AudioContext | null>(null);
  const sourceNodeRef = useRef<AudioBufferSourceNode | null>(null);
  const audioBufferRef = useRef<AudioBuffer | null>(null);
  const rawAudioRef = useRef<Uint8Array | null>(null); // Store raw PCM for download
  const analyserRef = useRef<AnalyserNode | null>(null);
  
  // Initialize AudioContext on mount
  useEffect(() => {
    // Only create on first user interaction usually, but here we prep it.
    // We will resume it on "Generate" or "Play".
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    if (AudioContextClass) {
      const ctx = new AudioContextClass({ sampleRate: 24000 }); // Gemini TTS usually 24k
      audioContextRef.current = ctx;
      
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 2048;
      analyserRef.current = analyser;
    }

    return () => {
      if (audioContextRef.current) {
        audioContextRef.current.close();
      }
    };
  }, []);

  const stopAudio = useCallback(() => {
    if (sourceNodeRef.current) {
      try {
        sourceNodeRef.current.stop();
        sourceNodeRef.current.disconnect();
      } catch (e) {
        // Ignore errors if already stopped
      }
      sourceNodeRef.current = null;
    }
    setIsPlaying(false);
  }, []);

  const playAudio = useCallback(async () => {
    if (!audioBufferRef.current || !audioContextRef.current || !analyserRef.current) return;

    // Ensure context is running
    if (audioContextRef.current.state === 'suspended') {
      await audioContextRef.current.resume();
    }

    stopAudio();

    const source = audioContextRef.current.createBufferSource();
    source.buffer = audioBufferRef.current;
    
    // Connect Source -> Analyser -> Destination
    source.connect(analyserRef.current);
    analyserRef.current.connect(audioContextRef.current.destination);

    source.onended = () => {
      setIsPlaying(false);
    };

    sourceNodeRef.current = source;
    source.start();
    setIsPlaying(true);
  }, [stopAudio]);

  const handleDownload = () => {
    if (!rawAudioRef.current) return;
    
    const wavBlob = createWavBlob(rawAudioRef.current, 24000);
    const url = URL.createObjectURL(wavBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gemini-speech-${voice}-${Date.now()}.wav`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleGenerate = async () => {
    if (!text.trim()) return;
    
    setIsGenerating(true);
    setError(null);
    stopAudio();
    setHasAudio(false);

    try {
      const base64Audio = await generateSpeech(text, voice, instruction);
      
      if (!audioContextRef.current) {
        throw new Error("Audio Context not initialized");
      }

      const rawBytes = decodeBase64(base64Audio);
      rawAudioRef.current = rawBytes;

      const buffer = await decodeAudioData(
        rawBytes, 
        audioContextRef.current,
        24000, 
        1
      );

      audioBufferRef.current = buffer;
      setHasAudio(true);
      
      // Auto-play after generation
      await playAudio();

    } catch (err) {
      setError("Failed to generate speech. Please check your API key and try again.");
      console.error(err);
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="bg-slate-900 rounded-3xl border border-slate-800 shadow-2xl overflow-hidden backdrop-blur-sm">
      {/* Controls Header */}
      <div className="p-6 border-b border-slate-800 flex flex-col gap-6 bg-slate-900/50">
        <div className="flex flex-col sm:flex-row gap-4 justify-between items-start sm:items-center">
          <div className="flex items-center gap-2">
            <label className="text-slate-400 text-sm font-medium">Voice Model:</label>
            <div className="relative">
              <select
                value={voice}
                onChange={(e) => setVoice(e.target.value as VoiceName)}
                className="appearance-none bg-slate-800 text-white pl-4 pr-10 py-2 rounded-lg border border-slate-700 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none cursor-pointer hover:bg-slate-750 transition-colors"
              >
                {Object.values(VoiceName).map((v) => (
                  <option key={v} value={v}>{v}</option>
                ))}
              </select>
              <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2 text-slate-400">
                <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
              </div>
            </div>
          </div>

          <button
            onClick={handleGenerate}
            disabled={isGenerating || !text.trim()}
            className={`
              flex items-center gap-2 px-6 py-2.5 rounded-xl font-semibold text-white shadow-lg shadow-indigo-500/20 transition-all
              ${isGenerating || !text.trim() 
                ? 'bg-slate-700 cursor-not-allowed opacity-70' 
                : 'bg-indigo-600 hover:bg-indigo-500 hover:scale-105 active:scale-95'
              }
            `}
          >
            {isGenerating ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>Generating...</span>
              </>
            ) : (
              <>
                <Wand2 className="w-5 h-5" />
                <span>Generate Audio</span>
              </>
            )}
          </button>
        </div>

        {/* Tone/Instruction Input */}
        <div className="relative group w-full">
            <div className="absolute top-3 left-3 text-slate-500">
                <Mic2 className="w-4 h-4" />
            </div>
            <input
              type="text"
              value={instruction}
              onChange={(e) => setInstruction(e.target.value)}
              placeholder="Voice Tone & Specs (e.g. 'Energetic and upbeat', 'Deep and cinematic', 'Whispering')"
              className="w-full bg-slate-800/50 text-slate-200 pl-10 pr-4 py-3 rounded-xl border border-slate-700 focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 outline-none placeholder:text-slate-500 transition-all"
            />
        </div>
      </div>

      <div className="p-6 grid gap-6">
        {/* Text Input Area */}
        <div className="relative group">
          <div className="absolute inset-0 bg-gradient-to-r from-indigo-500/10 to-purple-500/10 rounded-2xl opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none" />
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Enter text to synthesize... (Unlimited length)"
            className="w-full h-80 bg-slate-950/50 text-slate-100 p-6 rounded-2xl border border-slate-800 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none resize-none leading-relaxed text-lg shadow-inner font-light"
          />
          <div className="absolute bottom-4 right-4 text-xs text-slate-500 bg-slate-900/80 px-2 py-1 rounded border border-slate-800">
            {text.length.toLocaleString()} characters (Unlimited)
          </div>
        </div>

        {/* Visualizer & Playback Controls */}
        <div className={`
          relative rounded-2xl bg-slate-950 border border-slate-800 p-4 transition-all duration-500
          ${hasAudio ? 'opacity-100 translate-y-0' : 'opacity-50 translate-y-2 pointer-events-none'}
        `}>
          <div className="flex items-center justify-between mb-4">
             <div className="flex items-center gap-2 text-indigo-400">
                <Volume2 className="w-5 h-5" />
                <span className="text-sm font-medium tracking-wide uppercase">Audio Preview</span>
             </div>
             {hasAudio && (
               <div className="flex gap-2">
                 <button 
                   onClick={handleDownload}
                   title="Download WAV"
                   className="p-2 bg-slate-800 hover:bg-emerald-500/20 hover:text-emerald-400 rounded-full transition-colors text-slate-300 mr-2"
                 >
                   <Download className="w-5 h-5 fill-current" />
                 </button>

                 {isPlaying ? (
                   <button 
                     onClick={stopAudio}
                     className="p-2 bg-slate-800 hover:bg-red-500/20 hover:text-red-400 rounded-full transition-colors text-slate-300"
                   >
                     <Square className="w-5 h-5 fill-current" />
                   </button>
                 ) : (
                   <button 
                     onClick={playAudio}
                     className="p-2 bg-slate-800 hover:bg-indigo-500/20 hover:text-indigo-400 rounded-full transition-colors text-slate-300"
                   >
                     <Play className="w-5 h-5 fill-current" />
                   </button>
                 )}
               </div>
             )}
          </div>
          
          <AudioVisualizer 
            analyser={analyserRef.current} 
            isPlaying={isPlaying} 
          />
          
          {!hasAudio && !isGenerating && (
             <div className="absolute inset-0 flex items-center justify-center bg-slate-950/40 backdrop-blur-[1px] rounded-2xl">
                <p className="text-slate-500 text-sm">Generate audio to preview</p>
             </div>
          )}
        </div>

        {error && (
          <div className="p-4 bg-red-500/10 border border-red-500/20 rounded-xl text-red-400 text-sm flex items-center gap-2 animate-in fade-in slide-in-from-top-2">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
            </svg>
            {error}
          </div>
        )}
      </div>
    </div>
  );
};