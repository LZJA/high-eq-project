import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import { profileAPI } from "@/lib/api";
import { GENDERS, ZODIAC_SIGNS, CHINESE_ZODIAC, RELATIONSHIPS } from "@/types";
import { PageShell } from "@/components/PageShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "sonner";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ArrowLeft, Save } from "lucide-react";
import { IconProfileCard } from "@/components/icons/BrandIcons";
import { VoiceTextareaShell, appendVoiceText } from "@/components/VoiceInputButton";

interface PersonProfileFormProps {
  profileId?: string;
}

export default function PersonProfileForm({ profileId }: PersonProfileFormProps) {
  const [, setLocation] = useLocation();
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const [name, setName] = useState("");
  const [gender, setGender] = useState("");
  const [age, setAge] = useState<string>("");
  const [personality, setPersonality] = useState("");
  const [occupation, setOccupation] = useState("");
  const [zodiacSign, setZodiacSign] = useState("");
  const [chineseZodiac, setChineseZodiac] = useState("");
  const [hobbies, setHobbies] = useState("");
  const [relationship, setRelationship] = useState("");
  const [notes, setNotes] = useState("");

  const isEdit = !!profileId;

  useEffect(() => {
    if (profileId) {
      loadProfile();
    }
  }, [profileId]);

  const loadProfile = async () => {
    setIsLoading(true);
    try {
      const response = await profileAPI.getProfile(profileId!);
      const profile = response.data;
      setName(profile.name || "");
      setGender(profile.gender || "");
      setAge(profile.age?.toString() || "");
      setPersonality(profile.personality || "");
      setOccupation(profile.occupation || "");
      setZodiacSign(profile.zodiacSign || "");
      setChineseZodiac(profile.chineseZodiac || "");
      setHobbies(profile.hobbies || "");
      setRelationship(profile.relationship || "");
      setNotes(profile.notes || "");
    } catch {
      toast.error("加载人物档案失败");
      setLocation("/profiles");
    } finally {
      setIsLoading(false);
    }
  };

  const handleSave = async () => {
    if (!name.trim()) {
      toast.error("请输入姓名或称呼");
      return;
    }

    setIsSaving(true);
    try {
      const data = {
        name: name.trim(),
        gender: gender || undefined,
        age: age ? parseInt(age) : undefined,
        personality: personality.trim() || undefined,
        occupation: occupation.trim() || undefined,
        zodiacSign: zodiacSign || undefined,
        chineseZodiac: chineseZodiac || undefined,
        hobbies: hobbies.trim() || undefined,
        relationship: relationship || undefined,
        notes: notes.trim() || undefined,
      };

      if (isEdit) {
        await profileAPI.updateProfile(profileId!, data);
        toast.success("更新成功");
        setLocation(`/profiles/${profileId}`);
      } else {
        await profileAPI.createProfile(data);
        toast.success("创建成功");
        setLocation("/profiles");
      }
    } catch (error: any) {
      toast.error(error.response?.data?.message || error.message || "保存失败");
    } finally {
      setIsSaving(false);
    }
  };

  const handleGoBack = () => {
    if (window.history.length > 1) {
      window.history.back();
      return;
    }
    setLocation("/profiles");
  };

  if (isLoading) {
    return (
      <PageShell activePage="profiles" maxWidthClass="max-w-2xl">
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      </PageShell>
    );
  }

  return (
    <PageShell activePage="profiles" maxWidthClass="max-w-2xl">
      <Button
        variant="ghost"
        size="sm"
        className="mb-4 h-8 rounded-lg px-2.5 text-muted-foreground hover:bg-secondary hover:text-foreground"
        onClick={handleGoBack}
      >
        <ArrowLeft className="mr-1.5 size-4" />
        返回人物档案
      </Button>

      <section className="warm-card p-5 sm:p-7">
        <div className="mb-6 flex items-center gap-3 border-b border-border/80 pb-4">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-foreground">
            <IconProfileCard className="size-5" />
          </div>
          <div>
            <h1 className="text-lg font-semibold text-foreground">
              {isEdit ? "编辑人物档案" : "新建人物档案"}
            </h1>
            <p className="text-xs text-muted-foreground">
              补充对方的性格与相处背景，AI 会按你们的真实关系拿捏语气
            </p>
          </div>
        </div>

        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="name">
                姓名 / 称呼 <span className="text-tone-coral">*</span>
              </Label>
              <Input
                id="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="例如：张总监 / 小林"
                className="rounded-xl border-input shadow-none"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="gender">性别</Label>
              <Select value={gender} onValueChange={setGender}>
                <SelectTrigger className="w-full rounded-xl border-input shadow-none">
                  <SelectValue placeholder="选择性别" />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  {GENDERS.map((g) => (
                    <SelectItem key={g} value={g}>
                      {g}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* 关系类型：点选药丸 Chips */}
          <div className="space-y-2">
            <Label>与您的关系</Label>
            <div className="flex flex-wrap gap-2">
              {RELATIONSHIPS.map((rel) => {
                const isActive = relationship === rel;
                return (
                  <button
                    key={rel}
                    type="button"
                    onClick={() => setRelationship(isActive ? "" : rel)}
                    className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                      isActive
                        ? "border-tone-indigo-border bg-tone-indigo-soft text-tone-indigo"
                        : "border-border bg-card text-muted-foreground hover:bg-secondary/60 hover:text-foreground"
                    }`}
                  >
                    {rel}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="age">年龄</Label>
              <Input
                id="age"
                type="number"
                value={age}
                onChange={(e) => setAge(e.target.value)}
                placeholder="选填"
                className="rounded-xl border-input shadow-none"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="occupation">职业</Label>
              <Input
                id="occupation"
                value={occupation}
                onChange={(e) => setOccupation(e.target.value)}
                placeholder="例如：产品经理 / 设计师"
                className="rounded-xl border-input shadow-none"
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="personality">性格特点与沟通习惯</Label>
            <VoiceTextareaShell
              label="语音输入性格特点"
              disabled={isSaving}
              onTranscript={(t) => setPersonality((prev) => appendVoiceText(prev, t))}
            >
              <Textarea
                id="personality"
                value={personality}
                onChange={(e) => setPersonality(e.target.value)}
                placeholder="比如：慢热、吃软不吃硬、说话直但不记仇、喜欢先说结论…"
                rows={3}
                className="resize-none rounded-xl border-input pb-11 shadow-none"
              />
            </VoiceTextareaShell>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>星座</Label>
              <Select value={zodiacSign} onValueChange={setZodiacSign}>
                <SelectTrigger className="w-full rounded-xl border-input shadow-none">
                  <SelectValue placeholder="选填" />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  {ZODIAC_SIGNS.map((z) => (
                    <SelectItem key={z} value={z}>
                      {z}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>属相</Label>
              <Select value={chineseZodiac} onValueChange={setChineseZodiac}>
                <SelectTrigger className="w-full rounded-xl border-input shadow-none">
                  <SelectValue placeholder="选填" />
                </SelectTrigger>
                <SelectContent className="rounded-xl">
                  {CHINESE_ZODIAC.map((z) => (
                    <SelectItem key={z} value={z}>
                      {z}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="hobbies">兴趣爱好</Label>
            <Input
              id="hobbies"
              value={hobbies}
              onChange={(e) => setHobbies(e.target.value)}
              placeholder="多个爱好用逗号分隔，如：咖啡, 徒步, 摄影"
              className="rounded-xl border-input shadow-none"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="notes">补充备注</Label>
            <VoiceTextareaShell
              label="语音输入补充备注"
              disabled={isSaving}
              onTranscript={(t) => setNotes((prev) => appendVoiceText(prev, t))}
            >
              <Textarea
                id="notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="平时忌讳的话题、最近正在忙的事等…"
                rows={3}
                className="resize-none rounded-xl border-input pb-11 shadow-none"
              />
            </VoiceTextareaShell>
          </div>

          <div className="flex gap-2.5 pt-3">
            <Button
              onClick={handleSave}
              disabled={isSaving}
              className="h-11 flex-1 rounded-xl bg-primary text-sm font-medium text-primary-foreground shadow-sm shadow-primary/20 hover:bg-primary/92"
            >
              {isSaving ? (
                <>
                  <Spinner className="mr-2" />
                  保存中...
                </>
              ) : (
                <>
                  <Save className="mr-1.5 size-4" />
                  保存档案
                </>
              )}
            </Button>
            <Button
              variant="outline"
              onClick={handleGoBack}
              disabled={isSaving}
              className="h-11 rounded-xl border-border bg-card px-5 shadow-none"
            >
              取消
            </Button>
          </div>
        </div>
      </section>
    </PageShell>
  );
}
