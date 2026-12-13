from typing import Annotated, Literal

from pydantic import BaseModel, Field, StringConstraints

Category = Literal[
    "Personal Profile", "Preferences", "Experience", "Knowledge", "Relationships",
    "Projects", "Interaction History",
]
ShortText = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=160)]
MemoryContent = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=6000)]
LongText = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=20000)]


class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=20000)


class ChatRequest(BaseModel):
    messages: list[ChatMessage] = Field(min_length=1, max_length=50)
    use_memories: bool = True
    event_id: Annotated[str, StringConstraints(pattern=r"^[0-9a-f]{32}$")] | None = None


class ChatResponse(BaseModel):
    content: str
    model: str


class MemoryInput(BaseModel):
    title: ShortText
    content: MemoryContent
    category: Category
    source: ShortText = "Manual"
    important: bool = False
    enabled: bool = True


class MemoryCandidate(BaseModel):
    title: ShortText
    content: MemoryContent
    category: Category


class ArtifactInput(BaseModel):
    title: ShortText
    content: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100000)]


class TaskInput(BaseModel):
    tool_id: Literal["writer", "research", "analyzer", "planner", "memory", "automation"]
    input: LongText
    options: dict[ShortText, ShortText | bool | int | float | None] = Field(default_factory=dict, max_length=8)
    use_memories: bool = True


class Acknowledgement(BaseModel):
    status: Literal["read", "dismissed"]


class ReminderInput(BaseModel):
    message: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)]
    minutes: float = Field(gt=0, le=43200)
