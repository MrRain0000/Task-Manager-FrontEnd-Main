import {
  Box,
  Heading,
  Text,
  VStack,
  HStack,
  Card,
  Button,
  Icon,
  Avatar,
  Input,
  Progress,
  Grid,
  GridItem,
} from '@chakra-ui/react'
import { FiPlus, FiSearch, FiFolder, FiCheckCircle, FiClock, FiAlertCircle } from 'react-icons/fi'
import { useState, useEffect, useRef } from 'react'
import { useParams } from 'react-router-dom'
import { getProjects, getTasks, getActivityLogs, updateTask, assignTask, getProjectDetail, moveTask, createTask } from '../services/api'
import type { Project, ProjectDetail, Task, ProjectMember, ActivityLog } from '../services/api'
import Layout from '../components/Layout'
import KanbanBoard from '../components/KanbanBoard'

export default function ProjectDetailsPage() {
  const { projectId } = useParams<{ projectId: string }>()
  const [project, setProject] = useState<ProjectDetail | null>(null)
  const [members, setMembers] = useState<ProjectMember[]>([])
  const [tasks, setTasks] = useState<Task[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')
  const [isCreatingTask, setIsCreatingTask] = useState(false)
  const [newTaskTitle, setNewTaskTitle] = useState('')
  const [newTaskDesc, setNewTaskDesc] = useState('')
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>([])
  const [isSearching, setIsSearching] = useState(false)

  // Toast notification for incomplete subtasks error
  const [toast, setToast] = useState<{
    show: boolean
    message: string
    taskTitle: string
  }>({ show: false, message: '', taskTitle: '' })
  const [searchResults, setSearchResults] = useState<Task[] | null>(null)
  const dataLoadedRef = useRef(false)
  const searchTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    if (projectId && !dataLoadedRef.current) {
      dataLoadedRef.current = true
      loadProjectData(parseInt(projectId))
    }
  }, [projectId])

  const loadProjectData = async (id: number) => {
    try {
      const [projectsRes, tasksRes, projectDetailRes, logsRes] = await Promise.all([
        getProjects(),
        getTasks(id),
        getProjectDetail(id),
        getActivityLogs(id, 0, 10),
      ])
      const foundProject = projectsRes.data.projects.find((p: Project) => p.id === id)
      // Use projectDetailRes for full data including deadline and taskSummary
      console.log('Project Detail API Response:', projectDetailRes.data)
      if (projectDetailRes.data) {
        setProject(projectDetailRes.data)
      } else if (foundProject) {
        setProject(foundProject)
      }
      setTasks(tasksRes.data)
      setMembers(projectDetailRes.data.members || [])
      setActivityLogs(logsRes.data.content || [])
    } catch (error) {
      console.error('Failed to load project data:', error)
    } finally {
      setIsLoading(false)
    }
  }

  const handleCreateTask = async () => {
    if (!projectId || !newTaskTitle.trim()) return

    setIsCreatingTask(true)
    try {
      await createTask(parseInt(projectId), {
        title: newTaskTitle,
        description: newTaskDesc,
      })
      setNewTaskTitle('')
      setNewTaskDesc('')
      loadProjectData(parseInt(projectId))
    } catch (error) {
      console.error('Failed to create task:', error)
    } finally {
      setIsCreatingTask(false)
    }
  }

  const handleMoveTask = async (taskId: number, fromStatus: string, toStatus: string, toPosition: number) => {
    if (!projectId) return
    try {
      const response = await moveTask(parseInt(projectId), taskId, { toStatus: toStatus as Task['status'], toPosition })
      // API returns map: { "TODO": [...], "IN_PROGRESS": [...], ... }
      const affectedColumns = response.data as unknown as Record<string, Task[]>

      // Flatten all tasks from all affected columns
      const allAffectedTasks: Task[] = []
      Object.values(affectedColumns).forEach((columnTasks) => {
        if (Array.isArray(columnTasks)) {
          allAffectedTasks.push(...columnTasks)
        }
      })

      // Merge affected tasks into current state
      setTasks(currentTasks => {
        // Create a map of updated tasks by ID
        const updatedTaskMap = new Map<number, Task>()
        allAffectedTasks.forEach(t => updatedTaskMap.set(t.id, t))

        // Update existing tasks or keep them if not affected
        return currentTasks.map(task => {
          if (updatedTaskMap.has(task.id)) {
            return updatedTaskMap.get(task.id)!
          }
          return task
        })
      })
    } catch (error: any) {
      console.error('Failed to move task:', error)
      // Check if error is about incomplete subtasks when moving to DONE
      if (toStatus === 'DONE' && error?.message?.includes('sub-task')) {
        const task = tasks.find(t => t.id === taskId)
        setToast({
          show: true,
          message: 'Không thể chuyển sang Done - còn sub-task chưa hoàn thành',
          taskTitle: task?.title || 'Task'
        })
        // Auto hide after 5 seconds
        setTimeout(() => setToast(prev => ({ ...prev, show: false })), 5000)
      }
    }
  }

  // Debounced search
  useEffect(() => {
    if (searchTimeoutRef.current) {
      clearTimeout(searchTimeoutRef.current)
    }

    if (!searchQuery.trim()) {
      setSearchResults(null)
      return
    }

    setIsSearching(true)
    searchTimeoutRef.current = setTimeout(async () => {
      if (!projectId) return
      try {
        const response = await searchTasks(parseInt(projectId), searchQuery)
        setSearchResults(response.data.tasks)
      } catch (error) {
        console.error('Search failed:', error)
      } finally {
        setIsSearching(false)
      }
    }, 300)

    return () => {
      if (searchTimeoutRef.current) {
        clearTimeout(searchTimeoutRef.current)
      }
    }
  }, [searchQuery, projectId])

  const filteredTasks = searchResults !== null ? searchResults : tasks

  const completedTasks = tasks.filter(t => t.status === 'DONE').length
  const completionPercentage = tasks.length > 0 ? (completedTasks / tasks.length) * 100 : 0

  // Helper: Calculate days remaining until deadline
  const getDaysRemaining = (deadline?: string): number | null => {
    if (!deadline) return null
    const deadlineDate = new Date(deadline)
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    deadlineDate.setHours(0, 0, 0, 0)
    const diffTime = deadlineDate.getTime() - today.getTime()
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24))
    return diffDays
  }

  // Get real data from project
  const doneCount = (project as any)?.taskSummary?.doneCount ?? 0
  const totalTasks = (project as any)?.taskSummary?.totalTasks ?? 0
  const deadline = project?.deadline
  const daysRemaining = getDaysRemaining(deadline)

  return (
    <Layout>
      {/* Toast Notification */}
      {toast.show && (
        <Box
          position="fixed"
          top={20}
          left="50%"
          transform="translateX(-50%)"
          bg="red.50"
          border="1px solid"
          borderColor="red.200"
          borderRadius="md"
          p={4}
          boxShadow="2xl"
          zIndex={9999}
          maxW="500px"
          w="90%"
        >
          <HStack gap={3} align="start">
            <Icon as={FiAlertCircle} color="red.500" boxSize={5} mt={0.5} />
            <VStack align="stretch" gap={1} flex={1}>
              <Text fontWeight="semibold" color="red.700">
                {toast.message}
              </Text>
              <Text fontSize="sm" color="gray.600">
                Task: <b>{toast.taskTitle}</b>
              </Text>
              <Button
                size="xs"
                variant="ghost"
                color="red.600"
                alignSelf="end"
                onClick={() => setToast(prev => ({ ...prev, show: false }))}
              >
                Đóng
              </Button>
            </VStack>
          </HStack>
        </Box>
      )}
      <VStack align="stretch" gap={6}>
        {/* Header */}
        <Box>
          <HStack gap={2} mb={2} color="gray.500" fontSize="sm">
            <Text>Projects</Text>
            <Text>/</Text>
            <Text color="brand.500">{project?.name || 'Project'}</Text>
          </HStack>
          <HStack justify="space-between" align="start">
            <Box>
              <Heading size="xl" mb={2}>{project?.name || 'Project Details'}</Heading>
              <Text color="gray.500" maxW="600px">{project?.description}</Text>
            </Box>
            <HStack gap={-2}>
              {members.length > 0 ? (
                <>
                  {members.map((member, idx) => (
                    <Box key={member.userId} position="relative" zIndex={members.length - idx}>
                      <Avatar.Root size="sm" border="2px solid white">
                        <Avatar.Fallback
                          name={member.username}
                          bg={member.isVerified ? 'green.100' : 'blue.100'}
                          color={member.isVerified ? 'green.700' : 'blue.700'}
                        />
                      </Avatar.Root>
                    </Box>
                  ))}
                  <Box w="32px" h="32px" bg="gray.200" borderRadius="full" display="flex" alignItems="center" justifyContent="center" border="2px solid white">
                    <Text fontSize="xs" fontWeight="semibold">+{members.length}</Text>
                  </Box>
                </>
              ) : (
                <Box w="32px" h="32px" bg="gray.100" borderRadius="full" display="flex" alignItems="center" justifyContent="center">
                  <Text fontSize="xs" color="gray.400">-</Text>
                </Box>
              )}
            </HStack>
          </HStack>
        </Box>

        {/* Stats Cards */}
        <Grid templateColumns="repeat(3, 1fr)" gap={6}>
          <GridItem>
            <Card.Root bg="white" borderRadius="2xl" p={6}>
              <HStack gap={3} mb={3}>
                <Icon as={FiCheckCircle} color="blue.500" boxSize={5} />
                <Text fontSize="sm" color="gray.500" textTransform="uppercase">Tasks Completed</Text>
              </HStack>
              <Heading size="2xl" color="blue.600">{Math.round(completionPercentage)}%</Heading>
              <Progress.Root value={completionPercentage} size="sm" mt={3} colorPalette="blue">
                <Progress.Track>
                  <Progress.Range />
                </Progress.Track>
              </Progress.Root>
            </Card.Root>
          </GridItem>
          <GridItem>
            <Card.Root bg="white" borderRadius="2xl" p={6}>
              <HStack gap={3} mb={3}>
                <Icon as={FiFolder} color="purple.500" boxSize={5} />
                <Text fontSize="sm" color="gray.500" textTransform="uppercase">Milestones</Text>
              </HStack>
              <Heading size="2xl">{doneCount} <Text as="span" fontSize="lg" color="gray.400">/ {totalTasks}</Text></Heading>
            </Card.Root>
          </GridItem>
          <GridItem>
            <Card.Root bg="white" borderRadius="2xl" p={6}>
              <HStack gap={3} mb={3}>
                <Icon as={FiClock} color="orange.500" boxSize={5} />
                <Text fontSize="sm" color="gray.500" textTransform="uppercase">Launch Countdown</Text>
              </HStack>
              <Heading size="2xl" color={daysRemaining !== null && daysRemaining < 7 ? 'red.500' : 'orange.500'}>
                {daysRemaining !== null ? `${daysRemaining} Days` : 'No Deadline'}
              </Heading>
              <Text fontSize="sm" color="gray.500" mt={1}>
                {deadline ? `Deadline: ${new Date(deadline).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}` : 'No deadline set'}
              </Text>
            </Card.Root>
          </GridItem>
        </Grid>

        {/* Kanban Board */}
        <Card.Root bg="white" borderRadius="2xl" p={6}>
          <HStack justify="space-between" mb={6}>
            <Heading size="md">Active Workstream</Heading>
            <HStack gap={3}>
              <HStack gap={2} maxW="300px">
                <Icon as={FiSearch} color="gray.400" />
                <Input
                  placeholder="Tìm kiếm tasks..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  size="sm"
                />
                {isSearching && <Text fontSize="xs" color="gray.400">Đang tìm...</Text>}
              </HStack>
              <Button colorPalette="brand" size="sm" onClick={() => setIsCreatingTask(true)}>
                <Icon as={FiPlus} mr={2} />
                Add New Task
              </Button>
            </HStack>
          </HStack>

          {isLoading ? (
            <Text color="gray.400" textAlign="center" py={8}>Loading tasks...</Text>
          ) : (
            <KanbanBoard
              tasks={filteredTasks}
              projectId={parseInt(projectId || '0')}
              members={members}
              onMoveTask={handleMoveTask}
              onTaskUpdated={() => projectId && loadProjectData(parseInt(projectId))}
            />
          )}
        </Card.Root>

        {/* Project Guidelines & Team Activity */}
        <Grid templateColumns="repeat(2, 1fr)" gap={6}>
          <GridItem>
            <Card.Root bg="white" borderRadius="2xl" p={6}>
              <Heading size="md" mb={4}>Project Guidelines</Heading>
              <VStack align="stretch" gap={4}>
                <HStack gap={3} align="start">
                  <Box w="8px" h="8px" bg="brand.500" borderRadius="full" mt={2} />
                  <Box>
                    <Text fontWeight="medium" mb={1}>Tone of Voice</Text>
                    <Text fontSize="sm" color="gray.500">
                      Ensure all copy follows the 'Quiet Engineer' philosophy: minimal, professional, and unobtrusive branding.
                    </Text>
                  </Box>
                </HStack>
                <HStack gap={3} align="start">
                  <Box w="8px" h="8px" bg="orange.500" borderRadius="full" mt={2} />
                  <Box>
                    <Text fontWeight="medium" mb={1}>Critical Constraints</Text>
                    <Text fontSize="sm" color="gray.500">
                      All brand elements must retain minimal styling. Stay on-brand and offer space for learnability.
                    </Text>
                  </Box>
                </HStack>
              </VStack>
            </Card.Root>
          </GridItem>
          <GridItem>
            <Card.Root bg="white" borderRadius="2xl" p={6}>
              <Heading size="md" mb={4}>Team Activity</Heading>
              <VStack align="stretch" gap={4} maxH="200px" overflowY="auto">
                {activityLogs.length === 0 ? (
                  <Text fontSize="sm" color="gray.400" textAlign="center">Chưa có hoạt động nào</Text>
                ) : (
                  activityLogs.slice(0, 5).map((log) => (
                    <HStack key={log.id} gap={3} align="start">
                      <Box w="8px" h="8px" bg="brand.500" borderRadius="full" mt={2} />
                      <Box>
                        <Text fontSize="sm">
                          <Text as="span" fontWeight="semibold">{log.user?.username || 'Unknown'}</Text>
                          {' '}{log.description}
                        </Text>
                        <Text fontSize="xs" color="gray.400">
                          {new Date(log.createdAt).toLocaleString('vi-VN')}
                        </Text>
                      </Box>
                    </HStack>
                  ))
                )}
              </VStack>
            </Card.Root>
          </GridItem>
        </Grid>

        {/* Create Task Modal placeholder */}
        {isCreatingTask && (
          <Card.Root bg="white" borderRadius="2xl" p={6} position="fixed" top="50%" left="50%" transform="translate(-50%, -50%)" zIndex={1000} boxShadow="2xl" minW="400px">
            <Heading size="md" mb={4}>Add New Task</Heading>
            <VStack align="stretch" gap={4}>
              <Box>
                <Text fontSize="sm" fontWeight="medium" mb={1}>Task Title</Text>
                <Input
                  placeholder="Enter task title..."
                  value={newTaskTitle}
                  onChange={(e) => setNewTaskTitle(e.target.value)}
                />
              </Box>
              <Box>
                <Text fontSize="sm" fontWeight="medium" mb={1}>Description</Text>
                <Input
                  as="textarea"
                  placeholder="Enter task description..."
                  value={newTaskDesc}
                  onChange={(e) => setNewTaskDesc(e.target.value)}
                  h="80px"
                />
              </Box>
              <HStack gap={3} justify="flex-end">
                <Button variant="ghost" onClick={() => setIsCreatingTask(false)}>Cancel</Button>
                <Button colorPalette="brand" onClick={handleCreateTask} disabled={!newTaskTitle.trim()}>
                  Create Task
                </Button>
              </HStack>
            </VStack>
          </Card.Root>
        )}
        {isCreatingTask && (
          <Box position="fixed" inset={0} bg="blackAlpha.500" zIndex={999} onClick={() => setIsCreatingTask(false)} />
        )}
      </VStack>
    </Layout>
  )
}
