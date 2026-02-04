document.addEventListener('DOMContentLoaded', () => {
    // --- Elements ---
    const taskList = document.getElementById('task-list');
    const addTaskBtn = document.getElementById('add-task-btn');
    const modal = document.getElementById('task-modal');
    const closeModal = document.querySelector('.close-modal');
    const taskForm = document.getElementById('task-form');

    // Stats Elements
    const pointsDisplay = document.getElementById('points-display');
    const progressBar = document.getElementById('progress-bar');
    const progressText = document.getElementById('progress-text');
    const tasksCount = document.getElementById('tasks-count');

    // --- State ---
    let tasks = [];

    // --- Init ---
    fetchTasks();
    fetchStats();

    // --- Event Listeners ---
    addTaskBtn.addEventListener('click', () => openModal());
    closeModal.addEventListener('click', () => closeModalFunc());
    window.addEventListener('click', (e) => {
        if (e.target === modal) closeModalFunc();
    });

    taskForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const taskId = document.getElementById('task-id').value;
        const title = document.getElementById('task-title').value;
        const description = document.getElementById('task-desc').value;
        const dueDate = document.getElementById('task-date').value;

        const data = { title, description, due_date: dueDate };

        try {
            if (taskId) {
                // Edit
                await fetch(`/api/tasks/${taskId}`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(data)
                });
            } else {
                // Create
                await fetch('/api/tasks', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(data)
                });
            }
            closeModalFunc();
            fetchTasks();
            fetchStats();
        } catch (error) {
            console.error('Error saving task:', error);
        }
    });

    // --- Functions ---

    async function fetchTasks() {
        taskList.innerHTML = '<div class="loading-spinner"><i class="fas fa-spinner fa-spin"></i> Loading...</div>';
        try {
            const res = await fetch('/api/tasks');
            tasks = await res.json();
            renderTasks();
        } catch (error) {
            console.error('Error fetching tasks:', error);
            taskList.innerHTML = '<p>Error loading tasks.</p>';
        }
    }

    async function fetchStats() {
        try {
            const res = await fetch('/api/user/stats');
            const stats = await res.json();

            pointsDisplay.textContent = stats.points;
            progressBar.style.width = `${stats.progress}%`;
            progressText.textContent = `${stats.progress}% Completed`;
            tasksCount.textContent = `${stats.completed_tasks}/${stats.total_tasks}`;
        } catch (error) {
            console.error('Error fetching stats:', error);
        }
    }

    // Request notification permission on load
    if (Notification.permission !== 'granted') {
        Notification.requestPermission();
    }

    function renderTasks() {
        taskList.innerHTML = '';
        if (tasks.length === 0) {
            taskList.innerHTML = '<p style="text-align:center; color: #666;">No tasks found. Create one!</p>';
            return;
        }

        const now = new Date();

        tasks.forEach(task => {
            const isCompleted = task.status === 'completed';
            let dateStr = 'No due date';
            let reminderBadge = '';

            if (task.due_date) {
                const dueDate = new Date(task.due_date);
                dateStr = dueDate.toLocaleString();

                if (!isCompleted) {
                    const diffMs = dueDate - now;
                    const diffHrs = diffMs / (1000 * 60 * 60);
                    const diffDays = Math.ceil(diffHrs / 24);

                    if (diffMs < 0) {
                        reminderBadge = '<span class="reminder-badge overdue">Overdue</span>';
                    } else if (diffHrs < 24) {
                        const hrsLeft = Math.floor(diffHrs);
                        const minsLeft = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
                        reminderBadge = `<span class="reminder-badge due-soon">${hrsLeft}h ${minsLeft}m left</span>`;

                        // Trigger Notification if due strictly within 1 hour and not notified this session (simplified)
                        if (diffHrs < 1 && diffHrs > 0) {
                            // ideally we track if we notified already, but for this demo trigger on render is ok-ish 
                            // or better, Check Notifications separate from render loop
                        }
                    } else {
                        reminderBadge = `<span class="reminder-badge">${diffDays} days left</span>`;
                    }
                }
            }

            const taskEl = document.createElement('div');
            taskEl.className = `task-item ${isCompleted ? 'completed' : ''}`;
            taskEl.innerHTML = `
                <div class="task-content">
                    <div class="task-checkbox" onclick="toggleStatus(${task.id}, '${task.status}')"></div>
                    <div class="task-text">
                        <h4>${task.title} ${reminderBadge}</h4>
                        <p>${task.description || ''}</p>
                        <span class="task-meta"><i class="far fa-clock"></i> ${dateStr}</span>
                    </div>
                </div>
                <div class="task-actions">
                    <button onclick="editTask(${task.id})"><i class="fas fa-edit"></i></button>
                    <button class="delete-btn" onclick="deleteTask(${task.id})"><i class="fas fa-trash"></i></button>
                </div>
            `;
            taskList.appendChild(taskEl);
        });

        checkNotifications();
    }

    // New Function to handle notifications separately to avoid spamming on every render if we were to re-render often
    function checkNotifications() {
        if (Notification.permission !== 'granted') return;

        const now = new Date();
        tasks.forEach(task => {
            if (task.status !== 'completed' && task.due_date) {
                const dueDate = new Date(task.due_date);
                const diffMs = dueDate - now;
                const diffMins = diffMs / (1000 * 60);

                // Notify if due in exactly 15 mins (with a small window)
                if (diffMins > 0 && diffMins <= 15) {
                    // Simple check to avoid duplicate notifications (in a real app, store notified IDs in localStorage)
                    const notifKey = `notified-${task.id}-${dueDate.getTime()}`;
                    if (!sessionStorage.getItem(notifKey)) {
                        new Notification('Task Due Soon!', {
                            body: `"${task.title}" is due in less than 15 minutes!`,
                            icon: '/static/favicon.ico' // if exists
                        });
                        sessionStorage.setItem(notifKey, 'true');
                    }
                }
            }
        });
    }

    window.toggleStatus = async (id, currentStatus) => {
        const newStatus = currentStatus === 'completed' ? 'pending' : 'completed';
        try {
            await fetch(`/api/tasks/${id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ status: newStatus })
            });
            fetchTasks();
            fetchStats();
        } catch (error) {
            console.error('Error updating status:', error);
        }
    };

    window.deleteTask = async (id) => {
        if (!confirm('Are you sure you want to delete this task?')) return;
        try {
            await fetch(`/api/tasks/${id}`, { method: 'DELETE' });
            fetchTasks();
            fetchStats(); // Update stats after delete
        } catch (error) {
            console.error('Error deleting task:', error);
        }
    };

    window.editTask = (id) => {
        const task = tasks.find(t => t.id === id);
        if (task) {
            document.getElementById('task-id').value = task.id;
            document.getElementById('task-title').value = task.title;
            document.getElementById('task-desc').value = task.description;
            // Format date for datetime-local input (YYYY-MM-DDTHH:MM)
            // Note: task.due_date comes as 'YYYY-MM-DD HH:MM' from backend, replace space with T
            if (task.due_date) {
                document.getElementById('task-date').value = task.due_date.replace(' ', 'T');
            } else {
                document.getElementById('task-date').value = '';
            }

            document.getElementById('modal-title').textContent = 'Edit Task';
            openModal();
        }
    };

    function openModal() {
        modal.style.display = 'flex';
    }

    function closeModalFunc() {
        modal.style.display = 'none';
        taskForm.reset();
        document.getElementById('task-id').value = '';
        document.getElementById('modal-title').textContent = 'Add New Task';
    }

    // --- Background Customization ---
    const bgBtn = document.getElementById('bg-btn');
    const bgInput = document.getElementById('bg-input');
    const resetBgBtn = document.getElementById('reset-bg-btn');

    // Load saved background
    const savedBg = localStorage.getItem('custom-bg');
    if (savedBg) {
        document.body.style.backgroundImage = `url(${savedBg})`;
        resetBgBtn.style.display = 'flex';
    }

    bgBtn.addEventListener('click', () => {
        bgInput.click();
    });

    bgInput.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = function (event) {
                const bgUrl = event.target.result;
                document.body.style.backgroundImage = `url(${bgUrl})`;
                localStorage.setItem('custom-bg', bgUrl);
                resetBgBtn.style.display = 'flex';
            };
            reader.readAsDataURL(file);
        }
    });

    resetBgBtn.addEventListener('click', () => {
        document.body.style.backgroundImage = '';
        localStorage.removeItem('custom-bg');
        resetBgBtn.style.display = 'none';
    });
});
