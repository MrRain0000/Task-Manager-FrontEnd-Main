import {
  Box,
  Heading,
  Text,
  VStack,
  HStack,
  Card,
  Button,
  Icon,
  Badge,
  Avatar,
  Input,
  Separator,
} from '@chakra-ui/react'
import { FiArrowLeft, FiClock, FiSearch, FiActivity } from 'react-icons/fi'
import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { getProjects, getActivityLogs, type Project, type ActivityLog } from '../services/api'
import Layout from '../components/Layout'

interface ActivityWithProject extends ActivityLog {
  projectName: string
  projectId: number
}

interface GroupedActivities {
  date: string
  displayDate: string
  activities: ActivityWithProject[]
}

export default function TimelinePage() {
  const navigate = useNavigate()
  const [activities, setActivities] = useState<ActivityWithProject[]>([])
  const [filteredActivities, setFilteredActivities] = useState<ActivityWithProject[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')
  const [projects, setProjects] = useState<Project[]>([])

  useEffect(() => {
    loadAllActivities()
  }, [])

  useEffect(() => {
    if (searchQuery.trim() === '') {
      setFilteredActivities(activities)
    } else {
      const query = searchQuery.toLowerCase()
      setFilteredActivities(
        activities.filter(
          (a) =>
            a.description.toLowerCase().includes(query) ||
            a.user?.username?.toLowerCase().includes(query) ||
            a.projectName.toLowerCase().includes(query) ||
            a.actionType.toLowerCase().includes(query)
        )
      )
    }
  }, [searchQuery, activities])

  const loadAllActivities = async () => {
    try {
      setIsLoading(true)

      // Get all projects
      const projectsRes = await getProjects()
      const loadedProjects = projectsRes.data.projects || []
      setProjects(loadedProjects)

      // Fetch activity logs from all projects
      const allActivities: ActivityWithProject[] = []

      await Promise.all(
        loadedProjects.map(async (project) => {
          try {
            const logsRes = await getActivityLogs(project.id, 0, 100) // Get up to 100 per project
            const projectActivities = (logsRes.data.content || []).map((log) => ({
              ...log,
              projectName: project.name,
              projectId: project.id,
            }))
            allActivities.push(...projectActivities)
          } catch (error) {
            console.error(`Failed to load activity logs for project ${project.id}:`, error)
          }
        })
      )

      // Sort by time (newest first)
      allActivities.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())

      setActivities(allActivities)
      setFilteredActivities(allActivities)
    } catch (error) {
      console.error('Failed to load activities:', error)
    } finally {
      setIsLoading(false)
    }
  }

  const groupActivitiesByDate = (activities: ActivityWithProject[]): GroupedActivities[] => {
    const groups: { [key: string]: ActivityWithProject[] } = {}

    activities.forEach((activity) => {
      const date = new Date(activity.createdAt)
      const dateKey = date.toDateString()

      if (!groups[dateKey]) {
        groups[dateKey] = []
      }
      groups[dateKey].push(activity)
    })

    return Object.entries(groups).map(([dateKey, activities]) => {
      const date = new Date(dateKey)
      const today = new Date()
      const yesterday = new Date(today)
      yesterday.setDate(yesterday.getDate() - 1)

      let displayDate: string
      if (date.toDateString() === today.toDateString()) {
        displayDate = 'Today'
      } else if (date.toDateString() === yesterday.toDateString()) {
        displayDate = 'Yesterday'
      } else {
        displayDate = date.toLocaleDateString('en-US', {
          weekday: 'long',
          year: 'numeric',
          month: 'long',
          day: 'numeric',
        })
      }

      return { date: dateKey, displayDate, activities }
    })
  }

  const formatTime = (dateString: string) => {
    return new Date(dateString).toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    })
  }

  const getActionColor = (actionType: string) => {
    switch (actionType) {
      case 'CREATE':
        return 'green'
      case 'UPDATE':
        return 'blue'
      case 'DELETE':
        return 'red'
      case 'MOVE':
        return 'orange'
      case 'ASSIGN':
        return 'purple'
      default:
        return 'gray'
    }
  }

  const groupedActivities = groupActivitiesByDate(filteredActivities)

  return (
    <Layout>
      <VStack align="stretch" gap={6}>
        {/* Header */}
        <HStack justify="space-between" align="center">
          <HStack gap={4}>
            <Button variant="ghost" size="sm" onClick={() => navigate('/')}>
              <Icon as={FiArrowLeft} mr={2} />
              Back to Dashboard
            </Button>
            <Box>
              <Heading size="xl">Activity Timeline</Heading>
              <Text color="gray.500">
                {activities.length} activities across {projects.length} projects
              </Text>
            </Box>
          </HStack>
        </HStack>

        {/* Search & Filter */}
        <HStack justify="space-between">
          <HStack gap={2} maxW="500px" flex={1}>
            <Icon as={FiSearch} color="gray.400" />
            <Input
              placeholder="Search by description, user, project, or action type..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </HStack>
          <HStack gap={2}>
            <Button variant="ghost" size="sm" onClick={loadAllActivities}>
              <Icon as={FiClock} mr={2} />
              Refresh
            </Button>
          </HStack>
        </HStack>

        {/* Timeline */}
        <Card.Root bg="white" borderRadius="2xl" p={6}>
          {isLoading ? (
            <VStack align="center" py={12} gap={4}>
              <Icon as={FiActivity} boxSize={8} color="gray.400" />
              <Text color="gray.500">Loading activities...</Text>
            </VStack>
          ) : filteredActivities.length === 0 ? (
            <VStack align="center" py={12} gap={4}>
              <Icon as={FiActivity} boxSize={12} color="gray.300" />
              <Heading size="md" color="gray.500">
                {searchQuery ? 'No matching activities found' : 'No activities yet'}
              </Heading>
              <Text color="gray.400">
                {searchQuery
                  ? 'Try adjusting your search terms'
                  : 'Activities will appear here once team members start working on projects'}
              </Text>
            </VStack>
          ) : (
            <VStack align="stretch" gap={6}>
              {groupedActivities.map((group, groupIndex) => (
                <Box key={group.date}>
                  {/* Date Header */}
                  <HStack gap={4} mb={4}>
                    <Badge colorPalette="brand" variant="subtle" size="lg" px={4} py={1}>
                      {group.displayDate}
                    </Badge>
                    <Text fontSize="sm" color="gray.400">
                      {group.activities.length} activities
                    </Text>
                    {groupIndex < groupedActivities.length - 1 && <Box flex={1} />}
                  </HStack>

                  {/* Activities for this date */}
                  <VStack align="stretch" gap={3}>
                    {group.activities.map((activity) => (
                      <HStack
                        key={activity.id}
                        p={4}
                        bg="gray.50"
                        borderRadius="xl"
                        align="start"
                        gap={4}
                        _hover={{ bg: 'gray.100' }}
                        transition="background 0.2s"
                      >
                        {/* Time */}
                        <Box minW="70px">
                          <Text fontSize="sm" fontWeight="semibold" color="gray.600">
                            {formatTime(activity.createdAt)}
                          </Text>
                        </Box>

                        {/* User Avatar */}
                        <Avatar.Root size="sm">
                          <Avatar.Fallback
                            name={activity.user?.username || 'Unknown'}
                            bg="brand.100"
                            color="brand.700"
                            fontSize="xs"
                          />
                        </Avatar.Root>

                        {/* Activity Content */}
                        <Box flex={1}>
                          <HStack gap={2} mb={1} flexWrap="wrap">
                            <Text as="span" fontWeight="semibold">
                              {activity.user?.username || 'Unknown User'}
                            </Text>
                            <Badge
                              size="sm"
                              colorPalette={getActionColor(activity.actionType)}
                              textTransform="uppercase"
                            >
                              {activity.actionType}
                            </Badge>
                            <Text as="span" fontSize="sm" color="gray.500">
                              {activity.entityType}
                            </Text>
                          </HStack>
                          <Text fontSize="sm" color="gray.700">
                            {activity.description}
                          </Text>
                          <HStack gap={2} mt={2}>
                            <Badge variant="outline" size="sm">
                              {activity.projectName}
                            </Badge>
                            {activity.entityType === 'TASK' && (
                              <Text fontSize="xs" color="gray.400">
                                Task #{activity.entityId}
                              </Text>
                            )}
                          </HStack>
                        </Box>

                        {/* Exact Timestamp Tooltip */}
                        <Box>
                          <Text fontSize="xs" color="gray.400">
                            {new Date(activity.createdAt).toLocaleString('en-US', {
                              month: 'short',
                              day: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                              second: '2-digit',
                              hour12: true,
                            })}
                          </Text>
                        </Box>
                      </HStack>
                    ))}
                  </VStack>

                  {groupIndex < groupedActivities.length - 1 && (
                    <Separator my={6} borderColor="gray.200" />
                  )}
                </Box>
              ))}
            </VStack>
          )}
        </Card.Root>
      </VStack>
    </Layout>
  )
}
