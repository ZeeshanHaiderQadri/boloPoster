'use client'

import { useState } from 'react'
import { motion } from 'framer-motion'
import { Bell, Plus, ArrowRight, User, Shield, Palette, Key, Globe, Moon, Sun, Monitor, Save, Loader2 } from 'lucide-react'
import clsx from 'clsx'

const THEMES = [
  { id: 'dark', name: 'Dark', icon: Moon, bg: 'bg-gradient-to-br from-slate-900 to-slate-950', preview: 'bg-gradient-to-br from-[#0a0f1a] to-[#141419]' },
  { id: 'light', name: 'Light', icon: Sun, bg: 'bg-gradient-to-br from-white to-slate-100', preview: 'bg-gradient-to-br from-[#ffffff] to-[#f1f5f9]' },
  { id: 'green', name: 'Forest', icon: Monitor, bg: 'bg-gradient-to-br from-emerald-900 to-emerald-950', preview: 'bg-gradient-to-br from-[#064e3b] to-[#022c22]' },
  { id: 'blue', name: 'Ocean', icon: Globe, bg: 'bg-gradient-to-br from-blue-900 to-blue-950', preview: 'bg-gradient-to-br from-[#1e3a5f] to-[#112240]' },
];

const INTEGRATIONS = [
  { id: 'openai', name: 'OpenAI', description: 'GPT-4o, DALL·E 3, Embeddings', status: 'connected', color: '#10a37f' },
  { id: 'anthropic', name: 'Anthropic', description: 'Claude 3.5 Sonnet, Haiku', status: 'disconnected', color: '#d4a843' },
  { id: 'google', name: 'Google AI', description: 'Gemini 1.5 Pro, Imagen', status: 'disconnected', color: '#4285f4' },
  { id: 'ollama', name: 'Ollama', description: 'Local models: llama3, mistral, codellama', status: 'connected', color: '#000000' },
];

export default function SettingsPage() {
  const [activeTab, setActiveTab] = useState<'general' | 'appearance' | 'integrations' | 'notifications' | 'advanced'>('general');
  const [saving, setSaving] = useState(false);
  const [theme, setTheme] = useState('dark');

  const tabs: { id: 'general' | 'appearance' | 'integrations' | 'notifications' | 'advanced'; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'general', label: 'General', icon: User },
    { id: 'appearance', label: 'Appearance', icon: Palette },
    { id: 'integrations', label: 'Integrations', icon: Key },
    { id: 'notifications', label: 'Notifications', icon: Bell },
    { id: 'advanced', label: 'Advanced', icon: Shield },
  ];

  const handleSave = async () => {
    setSaving(true);
    await new Promise(r => setTimeout(r, 1000));
    setSaving(false);
  };

  return (
    <>
      {/* Main content */}
        <div className="w-full min-w-0">
          <div className="p-4 md:p-6 max-w-4xl">
            {/* Title row */}
            <div className="flex items-center justify-between mb-8">
              <div>
                <h1 className="text-[22px] font-bold tracking-tight">Settings</h1>
                <p className="text-[13px] text-white/40 mt-0.5">Manage your account, preferences, and integrations.</p>
              </div>
              <button onClick={handleSave} disabled={saving} className="flex items-center gap-2 px-4 py-2 rounded-lg bg-[#00d4aa] text-white text-[12.5px] font-semibold hover:bg-[#00b894] transition-colors disabled:opacity-50">
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                {saving ? 'Saving…' : 'Save Changes'}
              </button>
            </div>

            {/* Tab navigation */}
            <div className="flex gap-1 bg-white/5 border border-white/10 rounded-lg p-1 mb-6" role="tablist">
              {tabs.map(tab => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  role="tab"
                  aria-selected={activeTab === tab.id}
                  className={`flex items-center gap-2 px-4 py-2.5 rounded-md text-[13px] font-medium transition-colors ${activeTab === tab.id ? 'bg-white/10 text-white' : 'text-white/50 hover:text-white/70'}`}
                >
                  <tab.icon className="w-4 h-4" /> {tab.label}
                </button>
              ))}
            </div>

            {/* Tab panels */}
            <div className="bg-white/5 border border-white/10 rounded-xl overflow-hidden">
              {/* General */}
              {activeTab === 'general' && (
                <div className="p-6 space-y-8">
                  <section>
                    <h2 className="text-[11px] text-white/40 uppercase tracking-wide font-mono mb-4">Profile</h2>
                    <div className="grid md:grid-cols-2 gap-4">
                      <div>
                        <label className="text-[11px] text-white/40 uppercase tracking-wide font-mono block mb-1">Display Name</label>
                        <input type="text" defaultValue="Social Media Manager" className="w-full p-3 bg-white/5 border border-white/10 rounded-lg text-[13px] focus:outline-none focus:ring-1 focus:ring-[#00d4aa] focus:border-transparent" />
                      </div>
                      <div>
                        <label className="text-[11px] text-white/40 uppercase tracking-wide font-mono block mb-1">Username</label>
                        <input type="text" defaultValue="@boloposter" className="w-full p-3 bg-white/5 border border-white/10 rounded-lg text-[13px] focus:outline-none focus:ring-1 focus:ring-[#00d4aa] focus:border-transparent" />
                      </div>
                      <div className="md:col-span-2">
                        <label className="text-[11px] text-white/40 uppercase tracking-wide font-mono block mb-1">Bio</label>
                        <textarea defaultValue="Managing content across 6 platforms with AI-powered automation. Building the future of social media management." className="w-full h-24 p-3 bg-white/5 border border-white/10 rounded-lg text-[13px] focus:outline-none focus:ring-1 focus:ring-[#00d4aa] focus:border-transparent resize-none" />
                      </div>
                      <div>
                        <label className="text-[11px] text-white/40 uppercase tracking-wide font-mono block mb-1">Email</label>
                        <input type="email" defaultValue="manager@boloposter.com" className="w-full p-3 bg-white/5 border border-white/10 rounded-lg text-[13px] focus:outline-none focus:ring-1 focus:ring-[#00d4aa] focus:border-transparent" />
                      </div>
                      <div>
                        <label className="text-[11px] text-white/40 uppercase tracking-wide font-mono block mb-1">Timezone</label>
                        <select className="w-full p-3 bg-white/5 border border-white/10 rounded-lg text-[13px] focus:outline-none focus:ring-1 focus:ring-[#00d4aa] focus:border-transparent">
                          <option>America/New_York (EST)</option>
                          <option>America/Los_Angeles (PST)</option>
                          <option>Europe/London (GMT)</option>
                          <option>Europe/Berlin (CET)</option>
                          <option>Asia/Tokyo (JST)</option>
                        </select>
                      </div>
                    </div>
                  </section>

                  <section>
                    <h2 className="text-[11px] text-white/40 uppercase tracking-wide font-mono mb-4">Workspace</h2>
                    <div className="space-y-3">
                      <label className="flex items-center justify-between cursor-pointer">
                        <div>
                          <p className="font-medium">Team Collaboration</p>
                          <p className="text-[12px] text-white/40">Allow team members to access and edit content</p>
                        </div>
                        <input type="checkbox" defaultChecked className="w-5 h-5 accent-[#00d4aa]" />
                      </label>
                      <label className="flex items-center justify-between cursor-pointer">
                        <div>
                          <p className="font-medium">Approval Workflow</p>
                          <p className="text-[12px] text-white/40">Require approval before publishing scheduled posts</p>
                        </div>
                        <input type="checkbox" className="w-5 h-5 accent-[#00d4aa]" />
                      </label>
                      <label className="flex items-center justify-between cursor-pointer">
                        <div>
                          <p className="font-medium">AI Content Review</p>
                          <p className="text-[12px] text-white/40">Automatically review AI-generated content for brand safety</p>
                        </div>
                        <input type="checkbox" defaultChecked className="w-5 h-5 accent-[#00d4aa]" />
                      </label>
                    </div>
                  </section>
                </div>
              )}

              {/* Appearance */}
              {activeTab === 'appearance' && (
                <div className="p-6 space-y-8">
                  <section>
                    <h2 className="text-[11px] text-white/40 uppercase tracking-wide font-mono mb-4">Theme</h2>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                      {THEMES.map(t => (
                        <button
                          key={t.id}
                          onClick={() => setTheme(t.id)}
                          className={`relative aspect-[4/3] rounded-xl border-2 overflow-hidden transition-all ${theme === t.id ? 'border-[#00d4aa] ring-2 ring-[#00d4aa]/30' : 'border-white/10 hover:border-white/20'}`}
                        >
                          <div className={`absolute inset-0 ${t.preview}`} />
                          <div className="absolute bottom-0 left-0 right-0 p-3 bg-gradient-to-t from-black/80 to-transparent">
                            <div className="flex items-center gap-2">
                              <t.icon className="w-4 h-4" />
                              <span className="font-medium">{t.name}</span>
                            </div>
                          </div>
                          {theme === t.id && (
                            <div className="absolute top-2 right-2 w-6 h-6 rounded-full bg-[#00d4aa] flex items-center justify-center">
                              <svg className="w-4 h-4 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><polyline points="20 6 9 17 4 12"></polyline></svg>
                            </div>
                          )}
                        </button>
                      ))}
                    </div>
                  </section>

                  <section>
                    <h2 className="text-[11px] text-white/40 uppercase tracking-wide font-mono mb-4">Display</h2>
                    <div className="space-y-4">
                      <div className="grid md:grid-cols-2 gap-4">
                        <div>
                          <label className="text-[11px] text-white/40 uppercase tracking-wide font-mono block mb-1">Density</label>
                          <select className="w-full p-3 bg-white/5 border border-white/10 rounded-lg text-[13px] focus:outline-none focus:ring-1 focus:ring-[#00d4aa] focus:border-transparent">
                            <option>Comfortable</option>
                            <option>Compact</option>
                            <option>Spacious</option>
                          </select>
                        </div>
                        <div>
                          <label className="text-[11px] text-white/40 uppercase tracking-wide font-mono block mb-1">Animation</label>
                          <select className="w-full p-3 bg-white/5 border border-white/10 rounded-lg text-[13px] focus:outline-none focus:ring-1 focus:ring-[#00d4aa] focus:border-transparent">
                            <option>Full (recommended)</option>
                            <option>Reduced</option>
                            <option>None</option>
                          </select>
                        </div>
                      </div>
                      <label className="flex items-center justify-between cursor-pointer p-4 bg-white/3 rounded-lg">
                        <div>
                          <p className="font-medium">Reduced Motion</p>
                          <p className="text-[12px] text-white/40">Disable non-essential animations (respects system preference)</p>
                        </div>
                        <input type="checkbox" className="w-5 h-5 accent-[#00d4aa]" />
                      </label>
                      <label className="flex items-center justify-between cursor-pointer p-4 bg-white/3 rounded-lg">
                        <div>
                          <p className="font-medium">High Contrast</p>
                          <p className="text-[12px] text-white/40">Increase contrast for better readability</p>
                        </div>
                        <input type="checkbox" className="w-5 h-5 accent-[#00d4aa]" />
                      </label>
                    </div>
                  </section>
                </div>
              )}

              {/* Integrations */}
              {activeTab === 'integrations' && (
                <div className="p-6 space-y-6">
                  <section>
                    <div className="flex items-center justify-between mb-6">
                      <h2 className="text-[11px] text-white/40 uppercase tracking-wide font-mono">AI Providers</h2>
                      <button className="flex items-center gap-2 px-3 py-1.5 bg-white/5 border border-white/10 rounded-lg text-[12px] font-medium hover:bg-white/10 transition-colors">
                        <Plus className="w-3.5 h-3.5" /> Add Provider
                      </button>
                    </div>
                    <div className="space-y-3">
                      {INTEGRATIONS.map(integration => (
                        <div key={integration.id} className="p-4 bg-white/3 border border-white/10 rounded-xl flex items-center justify-between">
                          <div className="flex items-center gap-4">
                            <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: integration.color }}>
                              {integration.id === 'ollama' ? (
                                <svg className="w-6 h-6 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/></svg>
                              ) : integration.id === 'openai' ? (
                                <svg className="w-6 h-6 text-white" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm3.5-13H11V9H8.5v6H11v2.5h3.5V15H15V9h-2.5V6.5z"/></svg>
                              ) : integration.id === 'anthropic' ? (
                                <svg className="w-6 h-6 text-white" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2L2 7l10 5 10-5-10-5zm0 2.18L11.18 12 12 12.82V18h2v-5.18L12.82 12 12 11.18V6h-2v5.18L11.18 12 12 12.82z"/></svg>
                              ) : (
                                <svg className="w-6 h-6 text-white" viewBox="0 0 24 24" fill="currentColor"><path d="M12.545,10.239v3.821h5.445c-0.712,2.315-2.647,4.093-5.445,4.093c-3.324,0-6.033-2.719-6.033-6.067c0-3.359,2.719-6.067,6.033-6.067c1.495,0,2.857,0.548,3.858,1.451l3.076-3.077C17.983,2.383,15.372,1.025,12.545,1.025C7.257,1.025,3.025,5.257,3.025,10.555s4.232,9.53,9.52,9.53c4.832,0,7.421-2.555,7.421-5.896c0-2.011-0.975-3.793-2.438-4.803l-3.038,3.038c0.735,0.638,1.145,1.518,1.145,2.491c0,2.281-1.584,4.253-4.005,4.253c-2.62,0-4.392-1.826-4.392-4.093h6.773c0,2.177-1.407,3.982-3.649,3.982c-2.222,0-3.681-1.761-3.681-3.969c0-2.254,1.489-3.969,3.748-3.969c1.118,0,2.064,0.468,2.682,1.195L12.545,10.239z"/></svg>
                              )}
                            </div>
                            <div>
                              <p className="font-medium">{integration.name}</p>
                              <p className="text-[12px] text-white/40">{integration.description}</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-3">
                            <span className={`px-2 py-1 rounded-full text-[10px] font-medium uppercase tracking-wide ${integration.status === 'connected' ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' : 'bg-gray-500/20 text-gray-400 border border-gray-500/30'}`}>
                              {integration.status === 'connected' ? 'Connected' : 'Disconnected'}
                            </span>
                            <button className="px-3 py-1.5 bg-white/5 border border-white/10 rounded-lg text-[12px] font-medium hover:bg-white/10 transition-colors">
                              {integration.status === 'connected' ? 'Manage' : 'Connect'}
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>

                  <section>
                    <h2 className="text-[11px] text-white/40 uppercase tracking-wide font-mono mb-4">Social Platforms</h2>
                    <p className="text-white/40 mb-4">Manage connected social accounts in the <a href="/connections" className="text-[#00d4aa] hover:underline">Connections</a> page.</p>
                  </section>
                </div>
              )}

              {/* Notifications */}
              {activeTab === 'notifications' && (
                <div className="p-6 space-y-6">
                  <section>
                    <h2 className="text-[11px] text-white/40 uppercase tracking-wide font-mono mb-4">Email Notifications</h2>
                    <div className="space-y-3">
                      {[
                        { label: 'Post Published', desc: 'When a scheduled post goes live' },
                        { label: 'Post Failed', desc: 'When a post fails to publish' },
                        { label: 'Engagement Milestones', desc: 'When posts reach 1K, 10K, 100K interactions' },
                        { label: 'Weekly Digest', desc: 'Summary of performance every Monday' },
                        { label: 'AI Generation Complete', desc: 'When batch generation finishes' },
                        { label: 'Team Activity', desc: 'When team members comment or approve' },
                      ].map((n, i) => (
                        <label key={i} className="flex items-center justify-between cursor-pointer p-4 bg-white/3 border border-white/10 rounded-lg">
                          <div>
                            <p className="font-medium">{n.label}</p>
                            <p className="text-[12px] text-white/40">{n.desc}</p>
                          </div>
                          <input type="checkbox" defaultChecked={i < 3} className="w-5 h-5 accent-[#00d4aa]" />
                        </label>
                      ))}
                    </div>
                  </section>

                  <section>
                    <h2 className="text-[11px] text-white/40 uppercase tracking-wide font-mono mb-4">In-App Notifications</h2>
                    <div className="space-y-3">
                      {[
                        { label: 'Mentions & Replies', desc: 'Real-time alerts for social interactions' },
                        { label: 'Schedule Reminders', desc: '15 minutes before scheduled posts' },
                        { label: 'Error Alerts', desc: 'Immediate notification of publishing failures' },
                      ].map((n, i) => (
                        <label key={i} className="flex items-center justify-between cursor-pointer p-4 bg-white/3 border border-white/10 rounded-lg">
                          <div>
                            <p className="font-medium">{n.label}</p>
                            <p className="text-[12px] text-white/40">{n.desc}</p>
                          </div>
                          <input type="checkbox" defaultChecked className="w-5 h-5 accent-[#00d4aa]" />
                        </label>
                      ))}
                    </div>
                  </section>
                </div>
              )}

              {/* Advanced */}
              {activeTab === 'advanced' && (
                <div className="p-6 space-y-8">
                  <section>
                    <h2 className="text-[11px] text-white/40 uppercase tracking-wide font-mono mb-4">Data & Privacy</h2>
                    <div className="space-y-3">
                      <button className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-lg text-left font-medium hover:bg-white/10 transition-colors flex items-center justify-between">
                        <span>Export All Data</span>
                        <ArrowRight className="w-4 h-4 text-white/40" />
                      </button>
                      <button className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-lg text-left font-medium hover:bg-white/10 transition-colors flex items-center justify-between text-amber-400">
                        <span>Delete Account</span>
                        <ArrowRight className="w-4 h-4 text-amber-400" />
                      </button>
                    </div>
                  </section>

                  <section>
                    <h2 className="text-[11px] text-white/40 uppercase tracking-wide font-mono mb-4">Developer</h2>
                    <div className="space-y-4">
                      <div>
                        <label className="text-[11px] text-white/40 uppercase tracking-wide font-mono block mb-1">API Key</label>
                        <div className="flex gap-2">
                          <input type="password" defaultValue="sk_live_••••••••••••••••••••••••" className="flex-1 p-3 bg-white/5 border border-white/10 rounded-lg text-[13px] font-mono focus:outline-none focus:ring-1 focus:ring-[#00d4aa]" readOnly />
                          <button className="px-4 py-3 bg-white/5 border border-white/10 rounded-lg font-medium hover:bg-white/10">Copy</button>
                          <button className="px-4 py-3 bg-white/5 border border-white/10 rounded-lg font-medium hover:bg-white/10 text-amber-400">Regenerate</button>
                        </div>
                      </div>
                      <div>
                        <label className="text-[11px] text-white/40 uppercase tracking-wide font-mono block mb-1">Webhook URL</label>
                        <input type="url" placeholder="https://your-app.com/webhook/bolo" className="w-full p-3 bg-white/5 border border-white/10 rounded-lg text-[13px] focus:outline-none focus:ring-1 focus:ring-[#00d4aa]" />
                      </div>
                      <label className="flex items-center justify-between cursor-pointer p-4 bg-white/3 border border-white/10 rounded-lg">
                        <div>
                          <p className="font-medium">Developer Mode</p>
                          <p className="text-[12px] text-white/40">Enable debug logging and verbose API responses</p>
                        </div>
                        <input type="checkbox" className="w-5 h-5 accent-[#00d4aa]" />
                      </label>
                    </div>
                  </section>

                  <section>
                    <h2 className="text-[11px] text-white/40 uppercase tracking-wide font-mono mb-4">Danger Zone</h2>
                    <div className="p-4 bg-red-500/10 border border-red-500/20 rounded-xl">
                      <p className="text-red-400 font-medium mb-2">Irreversible Actions</p>
                      <p className="text-white/60 text-[13px] mb-4">These actions cannot be undone. Please proceed with caution.</p>
                      <div className="flex gap-3">
                        <button className="px-4 py-2 bg-red-500/20 border border-red-500/30 rounded-lg text-red-400 font-medium hover:bg-red-500/30">Reset All Settings</button>
                        <button className="px-4 py-2 bg-red-500/20 border border-red-500/30 rounded-lg text-red-400 font-medium hover:bg-red-500/30">Clear All Data</button>
                      </div>
                    </div>
                  </section>
                </div>
              )}
            </div>
          </div>
        </div>
    </>
  );
}